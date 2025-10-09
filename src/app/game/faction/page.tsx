
'use client';

import React, { useState } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Shield, Swords, Users, LogOut, Crown, MapPin, Target, Settings, Banknote, Home } from 'lucide-react';
import BottomBar from '@/components/game/BottomBar';
import Link from 'next/link';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useToast } from '@/hooks/use-toast';
import { AxialCoordinates } from '@/lib/types';


const FactionPage = () => {
    const { 
        player, 
        factions, 
        playerFactions, 
        strongholds,
        handleCreateFaction, 
        handleJoinFaction, 
        handleLeaveFaction,
        handleClaimStronghold,
        handleChallengeStronghold,
        updateFaction,
        updatePlayerFactionStatus,
    } = usePlayer();
    const { toast } = useToast();
    
    const [factionName, setFactionName] = useState('');
    const [factionTag, setFactionTag] = useState('');

    const playerFactionStatus = playerFactions.find(pf => pf.playerId === player.id);
    const factionDetails = factions.find(f => f.id === playerFactionStatus?.factionId);
    const factionMembers = playerFactions.filter(pf => pf.factionId === factionDetails?.id);

    const onCreate = () => {
        if (factionName.trim() && factionTag.trim()) {
            handleCreateFaction(factionName, factionTag);
        }
    };
    
    const handleRoleChange = (playerId: string, role: 'officer' | 'member') => {
        updatePlayerFactionStatus(playerId, { role });
        toast({ title: "Role Updated", description: `${playerId} is now an ${role}`});
    }

    const handleTransferLeadership = (playerId: string) => {
        if (!factionDetails) return;
        updateFaction(factionDetails.id, { leaderId: playerId });
        updatePlayerFactionStatus(player.id, { role: 'officer' });
        updatePlayerFactionStatus(playerId, { role: 'leader' });
        toast({ title: "Leadership Transferred!", description: `${playerId} is the new leader.` });
    }

    const handleKickMember = (playerId: string) => {
        // This would be a more complex operation, for now we just remove them
         updatePlayerFactionStatus(playerId, { factionId: null, role: 'member' });
         toast({ title: "Member Kicked", description: `${playerId} has been removed from the faction.` });
    }

    if (!player.factionId || !factionDetails) {
        return (
             <div className="flex flex-col h-full">
                 <div className="p-4 flex-shrink-0">
                    <Button asChild variant="outline">
                        <Link href="/game"><Home className="mr-2"/>Back to Map</Link>
                    </Button>
                </div>
                <div className="flex-grow p-4 md:p-8 flex items-center justify-center">
                    <Tabs defaultValue="join" className="w-full max-w-md">
                        <TabsList className="grid w-full grid-cols-2">
                            <TabsTrigger value="join">Join Faction</TabsTrigger>
                            <TabsTrigger value="create">Create Faction</TabsTrigger>
                        </TabsList>
                        <TabsContent value="join">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Join a Faction</CardTitle>
                                    <CardDescription>Pledge your allegiance and find strength in numbers.</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    {factions.map(faction => (
                                        <div key={faction.id} className="flex justify-between items-center p-3 border rounded-lg">
                                            <div>
                                                <p className="font-bold">{faction.name} [{faction.tag}]</p>
                                                <p className="text-xs text-muted-foreground">Members: {playerFactions.filter(pf => pf.factionId === faction.id).length}</p>
                                            </div>
                                            <Button onClick={() => handleJoinFaction(faction.id)}>Join</Button>
                                        </div>
                                    ))}
                                </CardContent>
                            </Card>
                        </TabsContent>
                        <TabsContent value="create">
                            <Card>
                                <CardHeader>
                                    <CardTitle>Create a Faction</CardTitle>
                                    <CardDescription>Forge your own path and lead others to glory.</CardDescription>
                                </CardHeader>
                                <CardContent className="space-y-4">
                                    <div className="space-y-2">
                                        <Label htmlFor="faction-name">Faction Name</Label>
                                        <Input id="faction-name" placeholder="The Silver Gryphons" value={factionName} onChange={e => setFactionName(e.target.value)} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label htmlFor="faction-tag">Faction Tag (3-5 chars)</Label>
                                        <Input id="faction-tag" placeholder="GRYPH" value={factionTag} onChange={e => setFactionTag(e.target.value.toUpperCase())} maxLength={5} />
                                    </div>
                                </CardContent>
                                <CardFooter>
                                    <Button className="w-full" onClick={onCreate}>Found Faction</Button>
                                </CardFooter>
                            </Card>
                        </TabsContent>
                    </Tabs>
                </div>
                {/* <BottomBar onEquip={() => {}} onUnequip={() => {}} onCraft={() => {}} /> */}
            </div>
        );
    }
    
    const isLeader = factionDetails.leaderId === player.id;
    const controlledTerritory = strongholds.filter(s => s.factionId === factionDetails.id);
    
    const getAdjacentUnclaimedHexes = (): AxialCoordinates[] => {
        const ownedHexes = new Set(controlledTerritory.map(t => t.id));
        const allClaimedHexes = new Set(strongholds.filter(s => s.factionId).map(s => s.id));
        const adjacentHexes = new Set<string>();

        const directions: [number, number][] = [
            [1, 0], [-1, 0], [0, 1], [0, -1], [1, -1], [-1, 1]
        ];

        const hexesToScan = controlledTerritory.length > 0
            ? controlledTerritory.map(t => ({ q: parseInt(t.id.split('_')[0]), r: parseInt(t.id.split('_')[1]) }))
            : [player.worldPosition];


        for (const hex of hexesToScan) {
            const { q, r } = hex;
            for (const [dq, dr] of directions) {
                const neighborQ = q + dq;
                const neighborR = r + dr;
                const neighborId = `${neighborQ}_${neighborR}`;
                if (!ownedHexes.has(neighborId) && !allClaimedHexes.has(neighborId)) {
                    adjacentHexes.add(neighborId);
                }
            }
        }
        return Array.from(adjacentHexes).map(id => {
            const [q, r] = id.split('_').map(Number);
            return { q, r };
        });
    };

    const claimableHexes = isLeader ? getAdjacentUnclaimedHexes() : [];

    return (
        <div className="flex flex-col h-full bg-muted/20">
            <div className="flex-grow p-4 md:p-8 overflow-y-auto">
                 <Card className="w-full max-w-4xl mx-auto">
                    <CardHeader className="text-center">
                         <div className="inline-block mx-auto mb-4">
                            <Link href="/game" className="text-sm text-muted-foreground hover:text-primary flex items-center gap-2">
                                <MapPin /> Back to World Map
                            </Link>
                        </div>
                        <div className="inline-block mx-auto p-4 bg-muted rounded-full border mb-4">
                            <Shield className="h-12 w-12 text-primary" />
                        </div>
                        <CardTitle className="text-3xl font-headline">{factionDetails.name} [{factionDetails.tag}]</CardTitle>
                        <CardDescription>Led by {factionMembers.find(m => m.playerId === factionDetails.leaderId)?.playerId === player.id ? 'You' : factionDetails.leaderId}</CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Tabs defaultValue="members">
                            <TabsList className="grid w-full grid-cols-4">
                                <TabsTrigger value="members"><Users className="mr-2 h-4 w-4" />Members</TabsTrigger>
                                <TabsTrigger value="territory"><Swords className="mr-2 h-4 w-4"/>Territory</TabsTrigger>
                                <TabsTrigger value="treasury"><Banknote className="mr-2 h-4 w-4"/>Treasury</TabsTrigger>
                                <TabsTrigger value="settings"><Settings className="mr-2 h-4 w-4" />Settings</TabsTrigger>
                            </TabsList>
                            <TabsContent value="members" className="mt-4">
                                <div className="space-y-2">
                                    {factionMembers.map(member => (
                                        <div key={member.playerId} className="flex justify-between items-center p-3 border rounded-lg bg-muted/50">
                                            <span className="font-bold">{member.playerId === player.id ? 'You' : member.playerId}</span>
                                            <div className="flex items-center gap-2">
                                                <span className="text-sm capitalize flex items-center gap-2">
                                                    {member.role === 'leader' && <Crown className="h-4 w-4 text-yellow-400" />}
                                                    {member.role}
                                                </span>
                                                {isLeader && member.playerId !== player.id && (
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button variant="ghost" size="sm"><Settings className="h-4 w-4"/></Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent>
                                                            {member.role === 'member' && <DropdownMenuItem onClick={() => handleRoleChange(member.playerId, 'officer')}>Promote to Officer</DropdownMenuItem>}
                                                            {member.role === 'officer' && <DropdownMenuItem onClick={() => handleRoleChange(member.playerId, 'member')}>Demote to Member</DropdownMenuItem>}
                                                            <DropdownMenuItem onClick={() => handleTransferLeadership(member.playerId)}>Transfer Leadership</DropdownMenuItem>
                                                            <DropdownMenuItem className="text-destructive" onClick={() => handleKickMember(member.playerId)}>Kick Member</DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                )}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </TabsContent>
                             <TabsContent value="territory" className="mt-4">
                                <h3 className="font-bold mb-2">Controlled Territories ({controlledTerritory.length})</h3>
                                {controlledTerritory.length > 0 ? (
                                    <div className="max-h-48 overflow-y-auto space-y-2 p-2 border rounded-lg">
                                        {controlledTerritory.map(s => (
                                            <div key={s.id} className="p-3 border rounded-lg bg-muted/20 flex justify-between items-center">
                                                <p className="font-bold flex items-center gap-2"><MapPin size={14}/> Territory ({s.id.replace('_', ', ')})</p>
                                                {isLeader && <p>Tax Rate: {s.taxRate * 100}%</p> }
                                            </div>
                                        ))}
                                    </div>
                                ) : <p className="text-sm text-muted-foreground">Your faction controls no territory.</p>}
                                
                                {isLeader && (
                                    <>
                                        <h3 className="font-bold mt-4 mb-2">Claimable Territories</h3>
                                        {claimableHexes.length > 0 ? (
                                            <div className="max-h-48 overflow-y-auto space-y-2 p-2 border rounded-lg">
                                            {claimableHexes.map(hex => (
                                                <div key={`${hex.q}_${hex.r}`} className="p-3 border rounded-lg bg-muted/20 flex justify-between items-center">
                                                    <div>
                                                        <p className="font-bold flex items-center gap-2"><MapPin size={14}/> Territory ({hex.q}, {hex.r})</p>
                                                        <p className="text-xs text-muted-foreground ml-6">Unclaimed land adjacent to your territory.</p>
                                                    </div>
                                                    <Button size="sm" onClick={() => handleClaimStronghold(`${hex.q}_${hex.r}`)}>Claim</Button>
                                                </div>
                                            ))}
                                            </div>
                                        ) : <p className="text-sm text-muted-foreground">No adjacent unclaimed territories to claim.</p>
                                        }
                                    </>
                                )}
                                <Button asChild variant="outline" className="mt-4 w-full">
                                    <Link href="/game"><MapPin className="mr-2" />Go to World Map</Link>
                                </Button>
                            </TabsContent>
                            <TabsContent value="treasury" className="mt-4">
                                <div className="text-center p-8 border rounded-lg bg-muted/50">
                                    <p className="text-muted-foreground">Faction Treasury</p>
                                    <p className="text-4xl font-bold font-headline text-yellow-400">{factionDetails.treasury.toLocaleString()}</p>
                                    <p className="text-xs text-muted-foreground">Gold</p>
                                </div>
                            </TabsContent>
                             <TabsContent value="settings" className="mt-4">
                                <Button variant="destructive" onClick={handleLeaveFaction} className="w-full">
                                    <LogOut className="mr-2 h-4 w-4"/> Leave Faction
                                </Button>
                            </TabsContent>
                        </Tabs>
                    </CardContent>
                </Card>
            </div>
        </div>
    );
};

export default FactionPage;
