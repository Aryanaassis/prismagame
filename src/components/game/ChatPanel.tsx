import React, { useState } from 'react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Send } from 'lucide-react';
import { usePlayer } from '@/contexts/PlayerContext';

const ChatPanel = () => {
    const { player, chatMessages, addChatMessage } = usePlayer();
    const [message, setMessage] = useState('');

    const handleSend = () => {
        if (message.trim()) {
            addChatMessage({ sender: player.name, text: message, color: 'text-primary-foreground' });
            setMessage('');
        }
    };

    return (
        <div className="flex flex-col h-48 border rounded-lg p-4 bg-muted/20">
            <ScrollArea className="flex-grow mb-4 pr-4">
                <div className="flex flex-col gap-2 text-sm">
                    {chatMessages.map((msg, index) => (
                        <div key={index}>
                            <span className={`font-bold ${msg.color}`}>{msg.sender}: </span>
                            <span>{msg.text}</span>
                        </div>
                    ))}
                </div>
            </ScrollArea>
            <div className="flex gap-2">
                <Input 
                    type="text" 
                    placeholder="Type a message..." 
                    className="bg-background"
                    value={message}
                    onChange={(e) => setMessage(e.target.value)}
                    onKeyPress={(e) => e.key === 'Enter' && handleSend()}
                />
                <Button onClick={handleSend}><Send className="h-4 w-4" /></Button>
            </div>
        </div>
    );
}

export default ChatPanel;
