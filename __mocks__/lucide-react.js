// Mock for lucide-react icons
const React = require('react');

// Create a mock component for PanelLeft
const PanelLeft = (props) => {
  return React.createElement('svg', {
    'data-testid': 'panel-left-icon',
    className: 'lucide lucide-panel-left',
    ...props
  });
};

// Export as default for named imports
PanelLeft.displayName = 'PanelLeft';

// Mock other icons that might be used
const Menu = () => React.createElement('svg', { 'data-testid': 'menu-icon' });
const X = () => React.createElement('svg', { 'data-testid': 'x-icon' });
const Plus = () => React.createElement('svg', { 'data-testid': 'plus-icon' });
const Minus = () => React.createElement('svg', { 'data-testid': 'minus-icon' });
const ChevronDown = () => React.createElement('svg', { 'data-testid': 'chevron-down-icon' });
const ChevronUp = () => React.createElement('svg', { 'data-testid': 'chevron-up-icon' });
const ChevronLeft = () => React.createElement('svg', { 'data-testid': 'chevron-left-icon' });
const ChevronRight = () => React.createElement('svg', { 'data-testid': 'chevron-right-icon' });
const Search = () => React.createElement('svg', { 'data-testid': 'search-icon' });
const Filter = () => React.createElement('svg', { 'data-testid': 'filter-icon' });
const Settings = () => React.createElement('svg', { 'data-testid': 'settings-icon' });
const User = () => React.createElement('svg', { 'data-testid': 'user-icon' });
const LogOut = () => React.createElement('svg', { 'data-testid': 'log-out-icon' });
const Home = () => React.createElement('svg', { 'data-testid': 'home-icon' });
const Map = () => React.createElement('svg', { 'data-testid': 'map-icon' });
const Sword = () => React.createElement('svg', { 'data-testid': 'sword-icon' });
const Swords = () => React.createElement('svg', { 'data-testid': 'swords-icon' });
const Shield = () => React.createElement('svg', { 'data-testid': 'shield-icon' });
const Trees = () => React.createElement('svg', { 'data-testid': 'trees-icon' });
const Leaf = () => React.createElement('svg', { 'data-testid': 'leaf-icon' });
const ArrowLeft = () => React.createElement('svg', { 'data-testid': 'arrow-left-icon' });
const Heart = () => React.createElement('svg', { 'data-testid': 'heart-icon' });
const Zap = () => React.createElement('svg', { 'data-testid': 'zap-icon' });
const Star = () => React.createElement('svg', { 'data-testid': 'star-icon' });
const Award = () => React.createElement('svg', { 'data-testid': 'award-icon' });
const Package = () => React.createElement('svg', { 'data-testid': 'package-icon' });
const ShoppingCart = () => React.createElement('svg', { 'data-testid': 'shopping-cart-icon' });
const MessageSquare = () => React.createElement('svg', { 'data-testid': 'message-square-icon' });
const Users = () => React.createElement('svg', { 'data-testid': 'users-icon' });
const Flag = () => React.createElement('svg', { 'data-testid': 'flag-icon' });
const Crown = () => React.createElement('svg', { 'data-testid': 'crown-icon' });
const Coins = () => React.createElement('svg', { 'data-testid': 'coins-icon' });
const Gem = () => React.createElement('svg', { 'data-testid': 'gem-icon' });
const Hammer = () => React.createElement('svg', { 'data-testid': 'hammer-icon' });
const Pickaxe = () => React.createElement('svg', { 'data-testid': 'pickaxe-icon' });
const Axe = () => React.createElement('svg', { 'data-testid': 'axe-icon' });
const Crosshair = () => React.createElement('svg', { 'data-testid': 'crosshair-icon' });
const Target = () => React.createElement('svg', { 'data-testid': 'target-icon' });
const Skull = () => React.createElement('svg', { 'data-testid': 'skull-icon' });
const Eye = () => React.createElement('svg', { 'data-testid': 'eye-icon' });
const EyeOff = () => React.createElement('svg', { 'data-testid': 'eye-off-icon' });
const Lock = () => React.createElement('svg', { 'data-testid': 'lock-icon' });
const Unlock = () => React.createElement('svg', { 'data-testid': 'unlock-icon' });
const Check = () => React.createElement('svg', { 'data-testid': 'check-icon' });
const XCircle = () => React.createElement('svg', { 'data-testid': 'x-circle-icon' });
const AlertCircle = () => React.createElement('svg', { 'data-testid': 'alert-circle-icon' });
const Info = () => React.createElement('svg', { 'data-testid': 'info-icon' });
const ExternalLink = () => React.createElement('svg', { 'data-testid': 'external-link-icon' });
const Download = () => React.createElement('svg', { 'data-testid': 'download-icon' });
const Upload = () => React.createElement('svg', { 'data-testid': 'upload-icon' });
const Trash2 = () => React.createElement('svg', { 'data-testid': 'trash2-icon' });
const Edit = () => React.createElement('svg', { 'data-testid': 'edit-icon' });
const Copy = () => React.createElement('svg', { 'data-testid': 'copy-icon' });
const Share = () => React.createElement('svg', { 'data-testid': 'share-icon' });
const Bookmark = () => React.createElement('svg', { 'data-testid': 'bookmark-icon' });
const Bell = () => React.createElement('svg', { 'data-testid': 'bell-icon' });
const Clock = () => React.createElement('svg', { 'data-testid': 'clock-icon' });
const Calendar = () => React.createElement('svg', { 'data-testid': 'calendar-icon' });
const BarChart = () => React.createElement('svg', { 'data-testid': 'bar-chart-icon' });
const PieChart = () => React.createElement('svg', { 'data-testid': 'pie-chart-icon' });
const TrendingUp = () => React.createElement('svg', { 'data-testid': 'trending-up-icon' });
const TrendingDown = () => React.createElement('svg', { 'data-testid': 'trending-down-icon' });

module.exports = {
  PanelLeft,
  Menu,
  X,
  Plus,
  Minus,
  ChevronDown,
  ChevronUp,
  ChevronLeft,
  ChevronRight,
  Search,
  Filter,
  Settings,
  User,
  LogOut,
  Home,
  Map,
  Sword,
  Swords,
  Shield,
  Trees,
  Leaf,
  ArrowLeft,
  Heart,
  Zap,
  Star,
  Award,
  Package,
  ShoppingCart,
  MessageSquare,
  Users,
  Flag,
  Crown,
  Coins,
  Gem,
  Hammer,
  Pickaxe,
  Axe,
  Crosshair,
  Target,
  Skull,
  Eye,
  EyeOff,
  Lock,
  Unlock,
  Check,
  XCircle,
  AlertCircle,
  Info,
  ExternalLink,
  Download,
  Upload,
  Trash2,
  Edit,
  Copy,
  Share,
  Bookmark,
  Bell,
  Clock,
  Calendar,
  BarChart,
  PieChart,
  TrendingUp,
  TrendingDown,
};