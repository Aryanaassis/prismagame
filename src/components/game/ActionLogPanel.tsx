import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';

const logs = [
  { time: '14:32:05', message: 'You enter the Whispering Woods.' },
  { time: '14:32:10', message: 'A wild Slime appears!' },
  { time: '14:32:12', message: 'You attack the Slime for 32 damage.' },
  { time: '14:32:13', message: 'Slime attacks you for 5 damage.' },
  { time: '14:32:15', message: 'You attack the Slime for 35 damage.' },
  { time: '14:32:16', message: 'You have defeated the Slime! You gain 10 EXP.' },
  { time: '14:32:20', message: 'You found 5 Gold.' },
];

const ActionLogPanel = () => {
  return (
    <Card className="flex-grow flex flex-col">
      <CardHeader>
        <CardTitle className="text-lg font-headline">Action Log</CardTitle>
      </CardHeader>
      <CardContent className="flex-grow flex flex-col min-h-0">
        <ScrollArea className="flex-grow h-full pr-4">
          <div className="flex flex-col gap-2 text-sm font-code">
            {logs.map((log, index) => (
              <div key={index}>
                <span className="text-muted-foreground/80 mr-2">[{log.time}]</span>
                <span>{log.message}</span>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};

export default ActionLogPanel;
