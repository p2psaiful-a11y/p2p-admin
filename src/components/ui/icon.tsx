import {
  Activity, BarChart3, Bell, Building2, CalendarDays, Car, CarFront, CircleHelp, ClipboardList, FileText, Fuel, Handshake,
  History, Hourglass, House, Inbox, LayoutDashboard, LayoutGrid, Lightbulb, Mail, Package, PartyPopper, PenLine, Plane,
  PlusCircle, Printer, Receipt, Settings, ShoppingCart, Smartphone, SprayCan, Users, Wallet, Wrench, type LucideIcon,
} from "lucide-react";

const ICONS: Record<string, LucideIcon> = {
  Activity, BarChart3, Bell, Building2, CalendarDays, Car, CarFront, ClipboardList, FileText, Fuel, Handshake, History,
  Hourglass, House, Inbox, LayoutDashboard, LayoutGrid, Lightbulb, Mail, Package, PartyPopper, PenLine, Plane, PlusCircle,
  Printer, Receipt, Settings, ShoppingCart, Smartphone, SprayCan, Users, Wallet, Wrench,
};

export function Icon({ name, className }: { name: string; className?: string }) {
  const C = ICONS[name] ?? CircleHelp;
  return <C className={className} aria-hidden />;
}
