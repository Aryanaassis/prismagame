import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ScrollArea } from '@/components/ui/scroll-area';
import { usePlayer } from '@/contexts/PlayerContext';

const ActionLogPanel = () => {
  const { logs } = usePlayer();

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
                <span dangerouslySetInnerHTML={{ __html: log.message }}></span>
              </div>
            ))}
          </div>
        </ScrollArea>
      </CardContent>
    </Card>
  );
};

export default ActionLogPanel;
