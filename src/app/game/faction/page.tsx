'use client';

import React, { useState } from 'react';
import { usePlayer } from '@/contexts/PlayerContext';
import { Card, CardContent, CardHeader, CardTitle, CardDescription, CardFooter } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Shield, Swords, Users, LogOut, Crown, MapPin, Target } from 'lucide-react';
import BottomBar from '@/components/game/BottomBar';
import Link from 'next/link';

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
    } = usePlayer();
    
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

    if (!player.factionId || !factionDetails) {
        return (
             <div className="flex flex-col h-full">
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
                <BottomBar onEquip={() => {}} onUnequip={() => {}} onCraft={() => {}} />
            </div>
        );
    }
    
    const isLeader = factionDetails.leaderId === player.id;
    const controlledStrongholds = strongholds.filter(s => s.factionId === factionDetails.id);

    return (
        <div className="flex flex-col h-full">
            <div className="flex-grow p-4 md:p-8">
                 <Card className="w-full max-w-4xl mx-auto">
                    <CardHeader className="text-center">
                        <div className="inline-block mx-auto p-4 bg-muted rounded-full border mb-4">
                            <Shield className="h-12 w-12 text-primary" />
                        </div>
                        <CardTitle className="text-3xl font-headline">{factionDetails.name} [{factionDetails.tag}]</CardTitle>
                        <CardDescription>Led by {factionMembers.find(m => m.playerId === factionDetails.leaderId)?.playerId === player.id ? 'You' : factionDetails.leaderId}</CardDescription>
                    </CardHeader>
                    <CardContent>
                         <Tabs defaultValue="members">
                            <TabsList className="grid w-full grid-cols-3">
                                <TabsTrigger value="members"><Users className="mr-2 h-4 w-4" />Members</TabsTrigger>
                                <TabsTrigger value="territory"><Swords className="mr-2 h-4 w-4"/>Territory</TabsTrigger>
                                <TabsTrigger value="settings"><LogOut className="mr-2 h-4 w-4" />Settings</TabsTrigger>
                            </TabsList>
                            <TabsContent value="members" className="mt-4">
                                <div className="space-y-2">
                                    {factionMembers.map(member => (
                                        <div key={member.playerId} className="flex justify-between items-center p-3 border rounded-lg bg-muted/50">
                                            <span className="font-bold">{member.playerId === player.id ? 'You' : member.playerId}</span>
                                            <span className="text-sm capitalize flex items-center gap-2">
                                                {member.role === 'leader' && <Crown className="h-4 w-4 text-yellow-400" />}
                                                {member.role}
                                            </span>
                                        </div>
                                    ))}
                                </div>
                            </TabsContent>
                             <TabsContent value="territory" className="mt-4">
                                <h3 className="font-bold mb-2">Controlled Strongholds</h3>
                                {controlledStrongholds.length > 0 ? (
                                    controlledStrongholds.map(s => <div key={s.id}>{s.id}</div>)
                                ) : <p className="text-sm text-muted-foreground">Your faction controls no territory.</p>}
                                
                                <h3 className="font-bold mt-4 mb-2">Contestable Strongholds</h3>
                                <div className="space-y-2">
                                {strongholds.map(stronghold => {
                                    const ownerFaction = factions.find(f => f.id === stronghold.factionId);
                                    return (
                                        <div key={stronghold.id} className="p-3 border rounded-lg bg-muted/20 flex justify-between items-center">
                                            <div>
                                                <p className="font-bold flex items-center gap-2"><MapPin size={14}/> Stronghold {stronghold.id}</p>
                                                <p className="text-xs text-muted-foreground ml-6">
                                                    {ownerFaction ? `Controlled by: ${ownerFaction.name}` : 'Unclaimed'}
                                                </p>
                                            </div>
                                            {isLeader && (
                                                <>
                                                    {!stronghold.factionId && <Button size="sm" onClick={() => handleClaimStronghold(stronghold.id)}>Claim</Button>}
                                                    {stronghold.factionId && stronghold.factionId !== player.factionId && !stronghold.battle && (
                                                        <Button size="sm" variant="destructive" onClick={() => handleChallengeStronghold(stronghold.id)}><Target size={14} className="mr-2"/> Challenge</Button>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                    )
                                })}
                                </div>
                                <Button asChild variant="outline" className="mt-4 w-full">
                                    <Link href="/game"><MapPin className="mr-2" />Go to World Map</Link>
                                </Button>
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
            <BottomBar onEquip={() => {}} onUnequip={() => {}} onCraft={() => {}} />
        </div>
    );
};

export default FactionPage;
