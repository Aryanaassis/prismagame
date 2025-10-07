import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Send } from 'lucide-react';

const messages = [
    { sender: 'System', text: 'Welcome to Eternal Echoes!', color: 'text-yellow-400' },
    { sender: 'Elara', text: 'Anyone want to group up for the Spider Queen?', color: 'text-blue-300' },
    { sender: 'Grimbold', text: 'I can join, need one more fang for my quest.', color: 'text-green-300' },
    { sender: 'Aethelred', text: 'Sounds good, I\'m in. Meet at the forest entrance?', color: 'text-primary-foreground' },
];

const ChatPanel = () => {
    return (
        <div className="flex flex-col h-48 border rounded-lg p-4 bg-muted/20">
            <ScrollArea className="flex-grow mb-4 pr-4">
                <div className="flex flex-col gap-2 text-sm">
                    {messages.map((msg, index) => (
                        <div key={index}>
                            <span className={`font-bold ${msg.color}`}>{msg.sender}: </span>
                            <span>{msg.text}</span>
                        </div>
                    ))}
                </div>
            </ScrollArea>
            <div className="flex gap-2">
                <Input type="text" placeholder="Type a message..." className="bg-background" />
                <Button><Send className="h-4 w-4" /></Button>
            </div>
        </div>
    );
}

export default ChatPanel;
