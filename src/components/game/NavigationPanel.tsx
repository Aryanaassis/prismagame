import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Minimap from './Minimap';

const NavigationPanel = () => {
  return (
    <Card>
      <CardHeader>
        <CardTitle className="text-lg font-headline">Whispering Woods</CardTitle>
        <p className="text-sm text-muted-foreground">Region: Eldoria</p>
      </CardHeader>
      <CardContent>
        <Minimap />
      </CardContent>
    </Card>
  );
};

export default NavigationPanel;
