import {
  Bookmark,
  CircleAlert,
  ClipboardList,
  FileText,
  LayoutDashboard,
  Mail,
  Settings,
} from 'lucide-react';

export const ACCOUNT_LINKS = [
  { href: '/dashboard', label: 'ওভারভিউ', shortLabel: 'ওভারভিউ', icon: LayoutDashboard },
  { href: '/dashboard/posts', label: 'আমার পোস্ট', shortLabel: 'আমার পোস্ট', icon: FileText },
  { href: '/profile/saved', label: 'সংরক্ষিত পোস্ট', shortLabel: 'সংরক্ষিত পোস্ট', icon: Bookmark },
  { href: '/dashboard/messages', label: 'বার্তা', shortLabel: 'বার্তা', icon: Mail },
  { href: '/dashboard/complaints', label: 'অভিযোগ', shortLabel: 'অভিযোগ', icon: CircleAlert },
  {
    href: '/profile/requests',
    label: 'বাসা দেখার অনুরোধ',
    shortLabel: 'বাসা দেখার অনুরোধ',
    icon: ClipboardList,
  },
  { href: '/dashboard/profile', label: 'প্রোফাইল সেটিংস', shortLabel: 'প্রোফাইল সেটিংস', icon: Settings },
] as const;
