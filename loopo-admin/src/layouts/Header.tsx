'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  AppBar, Toolbar, IconButton, Typography, Avatar,
  Menu, MenuItem, Box, Divider, ListItemIcon, Badge,
  List, ListItemButton, ListItemText, Button, Popover, TextField,
  Dialog, DialogContent, InputAdornment, Tooltip,
} from '@mui/material';
import FullscreenExit from '@mui/icons-material/FullscreenExit';
import {
  useDateRange, DATE_PRESETS, rangeForPreset, formatRange,
} from '@/providers/DateRangeProvider';
import MenuIcon from '@mui/icons-material/Menu';
import Logout from '@mui/icons-material/Logout';
import AccountCircle from '@mui/icons-material/AccountCircle';
import NotificationsOutlined from '@mui/icons-material/NotificationsOutlined';
import Search from '@mui/icons-material/Search';
import Fullscreen from '@mui/icons-material/Fullscreen';
import CalendarToday from '@mui/icons-material/CalendarToday';
import { useAuth } from '@/hooks/useAuth';
import { useMyNotifications } from '@/hooks/useMyNotifications';
import { usePathname, useRouter } from 'next/navigation';

interface HeaderProps {
  drawerWidth: number;
  handleDrawerToggle: () => void;
}

const PAGE_LABELS: Record<string, string> = {
  dashboard: 'Dashboard',
  users: 'Users',
  products: 'Products',
  categories: 'Categories',
  reports: 'Reports',
  payments: 'Payments',
  analytics: 'Analytics',
  reviews: 'Reviews',
  notifications: 'Notifications',
  roles: 'Roles & Permissions',
  settings: 'Settings',
  sellers: 'Sellers',
  kyc: 'KYC Verification',
  listings: 'Listings',
  add: 'Add',
  bulk: 'Bulk Upload',
  brands: 'Brands',
  messages: 'Messages',
  support: 'Support Tickets',
  complaints: 'Complaints',
  banners: 'Banners',
  ads: 'Advertisements',
  coupons: 'Coupons',
  'email-templates': 'Email Templates',
  cms: 'CMS Pages',
  blog: 'Blog',
  audit: 'Audit Logs',
  subscriptions: 'Subscriptions',
};

// Pages reachable from the global search box.
const SEARCHABLE_PAGES: { label: string; path: string }[] = [
  { label: 'Dashboard', path: '/dashboard' },
  { label: 'Users', path: '/users' },
  { label: 'Sellers', path: '/sellers' },
  { label: 'KYC Verification', path: '/kyc' },
  { label: 'All Listings', path: '/listings' },
  { label: 'Add Listing', path: '/listings/add' },
  { label: 'Pending Approval', path: '/listings?status=PENDING' },
  { label: 'Bulk Upload', path: '/listings/bulk' },
  { label: 'Categories', path: '/categories' },
  { label: 'Brands', path: '/brands' },
  { label: 'Payments', path: '/payments' },
  { label: 'Messages', path: '/messages' },
  { label: 'Support Tickets', path: '/support' },
  { label: 'Reviews', path: '/reviews' },
  { label: 'Complaints', path: '/complaints' },
  { label: 'Reports', path: '/reports' },
  { label: 'Banners', path: '/banners' },
  { label: 'Advertisements', path: '/ads' },
  { label: 'Coupons', path: '/coupons' },
  { label: 'Email Templates', path: '/email-templates' },
  { label: 'Notifications', path: '/notifications' },
  { label: 'CMS Pages', path: '/cms' },
  { label: 'Blog', path: '/blog' },
  { label: 'System Settings', path: '/settings' },
  { label: 'Roles & Permissions', path: '/roles' },
  { label: 'Audit Logs', path: '/audit' },
];

const toInputDate = (d: Date) => {
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
};

export default function Header({ drawerWidth, handleDrawerToggle }: HeaderProps) {
  const { range, setRange } = useDateRange();
  const [dateAnchor, setDateAnchor] = useState<null | HTMLElement>(null);
  const [customStart, setCustomStart] = useState(toInputDate(range.start));
  const [customEnd, setCustomEnd] = useState(toInputDate(range.end));
  const [searchOpen, setSearchOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [isFullscreen, setIsFullscreen] = useState(false);

  useEffect(() => {
    const onChange = () => setIsFullscreen(Boolean(document.fullscreenElement));
    document.addEventListener('fullscreenchange', onChange);
    // Ctrl/Cmd+K opens search.
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSearchOpen(true);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('fullscreenchange', onChange);
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    else document.documentElement.requestFullscreen?.().catch(() => {});
  };

  const pageMatches = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? SEARCHABLE_PAGES.filter((p) => p.label.toLowerCase().includes(q)).slice(0, 6) : SEARCHABLE_PAGES.slice(0, 6);
  }, [query]);

  const goSearch = (path: string) => {
    setSearchOpen(false);
    setQuery('');
    router.push(path);
  };

  const applyCustomRange = () => {
    const start = new Date(customStart);
    const end = new Date(customEnd);
    if (isNaN(start.getTime()) || isNaN(end.getTime()) || start > end) return;
    start.setHours(0, 0, 0, 0);
    end.setHours(23, 59, 59, 999);
    setRange({ start, end, preset: 'custom' });
    setDateAnchor(null);
  };

  const { user, logout } = useAuth();
  const [anchorEl, setAnchorEl] = useState<null | HTMLElement>(null);
  const [notifAnchorEl, setNotifAnchorEl] = useState<null | HTMLElement>(null);
  const pathname = usePathname();
  const router = useRouter();
  const { items: notifications, unreadCount, markRead, markAllRead } = useMyNotifications();

  const handleNotificationClick = (notif: { id: string; isRead: boolean; link?: string | null }) => {
    if (!notif.isRead) markRead(notif.id);
    setNotifAnchorEl(null);
    if (notif.link) router.push(notif.link);
  };

  const timeAgo = (iso: string) => {
    const diffMs = Date.now() - new Date(iso).getTime();
    const mins = Math.floor(diffMs / 60000);
    if (mins < 1) return 'just now';
    if (mins < 60) return `${mins}m ago`;
    const hours = Math.floor(mins / 60);
    if (hours < 24) return `${hours}h ago`;
    return `${Math.floor(hours / 24)}d ago`;
  };

  const segments = pathname.split('/').filter(Boolean);
  const currentPage = PAGE_LABELS[segments[segments.length - 1]] || 'Admin Portal';

  return (
    <AppBar
      position="fixed"
      elevation={0}
      sx={{
        width: { sm: `calc(100% - ${drawerWidth}px)` },
        ml: { sm: `${drawerWidth}px` },
        bgcolor: 'background.paper',
        color: 'text.primary',
        borderBottom: '1px solid #e2e8f0',
      }}
    >
      <Toolbar sx={{ minHeight: '72px !important', px: 3, justifyContent: 'space-between' }}>
        <Box sx={{ display: 'flex', alignItems: 'center' }}>
          <IconButton
            color="inherit"
            edge="start"
            onClick={handleDrawerToggle}
            sx={{ mr: 2, display: { sm: 'none' } }}
          >
            <MenuIcon />
          </IconButton>
          <Typography variant="h6" sx={{ fontWeight: 700 }}>
            {currentPage}
          </Typography>
        </Box>

        {/* Right Actions */}
        <Box sx={{ display: 'flex', alignItems: 'center', gap: 2 }}>
          {/* Date range picker (drives dashboard/analytics figures) */}
          <Box
            onClick={(e) => {
              setCustomStart(toInputDate(range.start));
              setCustomEnd(toInputDate(range.end));
              setDateAnchor(e.currentTarget);
            }}
            sx={{
              display: { xs: 'none', md: 'flex' }, alignItems: 'center', gap: 1,
              border: '1px solid #e2e8f0', borderRadius: 2, px: 2, py: 1,
              cursor: 'pointer', '&:hover': { bgcolor: '#f8fafc' }
            }}
          >
            <Typography variant="body2" sx={{ color: '#475569', fontWeight: 500 }}>
              {formatRange(range)}
            </Typography>
            <CalendarToday sx={{ fontSize: 18, color: '#64748b' }} />
          </Box>
          <Popover
            open={Boolean(dateAnchor)}
            anchorEl={dateAnchor}
            onClose={() => setDateAnchor(null)}
            anchorOrigin={{ vertical: 'bottom', horizontal: 'right' }}
            transformOrigin={{ vertical: 'top', horizontal: 'right' }}
            slotProps={{ paper: { sx: { mt: 1, p: 2, width: 300, borderRadius: 2 } } }}
          >
            <Typography variant="subtitle2" sx={{ fontWeight: 700, mb: 1 }}>Date range</Typography>
            <List dense sx={{ py: 0 }}>
              {DATE_PRESETS.map((p) => (
                <ListItemButton
                  key={p.key}
                  selected={range.preset === p.key}
                  onClick={() => { setRange(rangeForPreset(p.key)); setDateAnchor(null); }}
                  sx={{ borderRadius: 1 }}
                >
                  <ListItemText primary={p.label} />
                </ListItemButton>
              ))}
            </List>
            <Divider sx={{ my: 1.5 }} />
            <Typography variant="caption" sx={{ fontWeight: 600, color: '#64748b' }}>Custom range</Typography>
            <Box sx={{ display: 'flex', gap: 1, mt: 1 }}>
              <TextField
                type="date" size="small" label="From" value={customStart}
                onChange={(e) => setCustomStart(e.target.value)}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { max: customEnd } }}
              />
              <TextField
                type="date" size="small" label="To" value={customEnd}
                onChange={(e) => setCustomEnd(e.target.value)}
                slotProps={{ inputLabel: { shrink: true }, htmlInput: { min: customStart, max: toInputDate(new Date()) } }}
              />
            </Box>
            <Button
              fullWidth variant="contained" size="small" sx={{ mt: 1.5, textTransform: 'none' }}
              disabled={!customStart || !customEnd || customStart > customEnd}
              onClick={applyCustomRange}
            >
              Apply
            </Button>
          </Popover>

          <Tooltip title="Search (Ctrl+K)">
            <IconButton color="inherit" size="small" sx={{ ml: 1, color: '#64748b' }} onClick={() => setSearchOpen(true)}>
              <Search fontSize="small" />
            </IconButton>
          </Tooltip>
          <Dialog open={searchOpen} onClose={() => setSearchOpen(false)} fullWidth maxWidth="sm">
            <DialogContent sx={{ p: 2 }}>
              <TextField
                autoFocus fullWidth size="small" placeholder="Search users, listings, or pages…"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && query.trim()) goSearch(`/users?search=${encodeURIComponent(query.trim())}`);
                }}
                slotProps={{ input: { startAdornment: <InputAdornment position="start"><Search fontSize="small" /></InputAdornment> } }}
              />
              <List dense sx={{ mt: 1 }}>
                {query.trim() && (
                  <>
                    <ListItemButton onClick={() => goSearch(`/users?search=${encodeURIComponent(query.trim())}`)}>
                      <ListItemText primary={`Search users for "${query.trim()}"`} />
                    </ListItemButton>
                    <ListItemButton onClick={() => goSearch(`/sellers?search=${encodeURIComponent(query.trim())}`)}>
                      <ListItemText primary={`Search sellers for "${query.trim()}"`} />
                    </ListItemButton>
                    <ListItemButton onClick={() => goSearch(`/listings?search=${encodeURIComponent(query.trim())}`)}>
                      <ListItemText primary={`Search listings for "${query.trim()}"`} />
                    </ListItemButton>
                    <Divider sx={{ my: 0.5 }} />
                  </>
                )}
                <Typography variant="caption" sx={{ px: 2, color: '#94a3b8', fontWeight: 600 }}>Pages</Typography>
                {pageMatches.map((p) => (
                  <ListItemButton key={p.path} onClick={() => goSearch(p.path)}>
                    <ListItemText primary={p.label} secondary={p.path} />
                  </ListItemButton>
                ))}
                {pageMatches.length === 0 && (
                  <Typography variant="body2" sx={{ px: 2, py: 1, color: 'text.secondary' }}>No matching pages</Typography>
                )}
              </List>
            </DialogContent>
          </Dialog>

          <IconButton
            color="inherit"
            size="small"
            sx={{ color: '#64748b' }}
            onClick={(e) => setNotifAnchorEl(e.currentTarget)}
          >
            <Badge badgeContent={unreadCount} color="error" sx={{ '& .MuiBadge-badge': { minWidth: 16, height: 16, fontSize: '0.65rem' } }}>
              <NotificationsOutlined fontSize="small" />
            </Badge>
          </IconButton>
          <Menu
            anchorEl={notifAnchorEl}
            open={Boolean(notifAnchorEl)}
            onClose={() => setNotifAnchorEl(null)}
            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
            slotProps={{
              paper: {
                sx: {
                  mt: 1, width: 360, maxHeight: 440, borderRadius: 2,
                  boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
                },
              },
            }}
          >
            <Box sx={{ px: 2, py: 1.25, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 700 }}>Notifications</Typography>
              {unreadCount > 0 && (
                <Button size="small" sx={{ textTransform: 'none', fontSize: '0.75rem' }} onClick={() => markAllRead()}>
                  Mark all read
                </Button>
              )}
            </Box>
            <Divider />
            {notifications.length === 0 ? (
              <Box sx={{ px: 2, py: 4, textAlign: 'center' }}>
                <Typography variant="body2" color="text.secondary">You&apos;re all caught up</Typography>
              </Box>
            ) : (
              <List sx={{ py: 0 }}>
                {notifications.map((notif) => (
                  <ListItemButton
                    key={notif.id}
                    onClick={() => handleNotificationClick(notif)}
                    sx={{
                      alignItems: 'flex-start',
                      bgcolor: notif.isRead ? 'transparent' : '#eff6ff',
                      borderBottom: '1px solid #f1f5f9',
                    }}
                  >
                    <ListItemText
                      primary={
                        <Typography variant="body2" sx={{ fontWeight: notif.isRead ? 500 : 700 }}>
                          {notif.title}
                        </Typography>
                      }
                      secondary={
                        <>
                          <Typography variant="caption" color="text.secondary" component="span" sx={{ display: 'block' }}>
                            {notif.message}
                          </Typography>
                          <Typography variant="caption" sx={{ color: '#94a3b8' }}>
                            {timeAgo(notif.createdAt)}
                          </Typography>
                        </>
                      }
                    />
                  </ListItemButton>
                ))}
              </List>
            )}
            <Divider />
            <MenuItem onClick={() => { setNotifAnchorEl(null); router.push('/notifications'); }} sx={{ justifyContent: 'center', py: 1.25 }}>
              <Typography variant="body2" sx={{ fontWeight: 600, color: '#2563eb' }}>View all notifications</Typography>
            </MenuItem>
          </Menu>

          <Tooltip title={isFullscreen ? 'Exit full screen' : 'Full screen'}>
            <IconButton color="inherit" size="small" sx={{ color: '#64748b' }} onClick={toggleFullscreen}>
              {isFullscreen ? <FullscreenExit fontSize="small" /> : <Fullscreen fontSize="small" />}
            </IconButton>
          </Tooltip>

          {/* User Avatar & Menu */}
          <IconButton onClick={(e) => setAnchorEl(e.currentTarget)} size="small" sx={{ ml: 0.5 }}>
            <Avatar sx={{ width: 34, height: 34, bgcolor: '#1d4ed8', fontSize: '0.85rem', fontWeight: 600 }}>
              {user?.firstName?.[0] || user?.email?.[0]?.toUpperCase() || 'A'}
            </Avatar>
          </IconButton>
          <Menu
            anchorEl={anchorEl}
            open={Boolean(anchorEl)}
            onClose={() => setAnchorEl(null)}
            onClick={() => setAnchorEl(null)}
            transformOrigin={{ horizontal: 'right', vertical: 'top' }}
            anchorOrigin={{ horizontal: 'right', vertical: 'bottom' }}
            slotProps={{
              paper: {
                sx: {
                  mt: 1, minWidth: 200, borderRadius: 2,
                  boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1), 0 4px 6px -4px rgb(0 0 0 / 0.1)',
                },
              },
            }}
          >
            <Box sx={{ px: 2, py: 1.5 }}>
              <Typography variant="subtitle2" sx={{ fontWeight: 600 }}>
                {user?.firstName ? `${user.firstName} ${user.lastName || ''}`.trim() : 'Admin User'}
              </Typography>
              <Typography variant="caption" color="text.secondary">
                {user?.email || 'admin@loopo.com'}
              </Typography>
            </Box>
            <Divider />
            <MenuItem onClick={() => router.push('/settings')}>
              <ListItemIcon><AccountCircle fontSize="small" /></ListItemIcon>
              Profile
            </MenuItem>
            <Divider />
            <MenuItem onClick={logout} sx={{ color: 'error.main' }}>
              <ListItemIcon><Logout fontSize="small" sx={{ color: 'error.main' }} /></ListItemIcon>
              Logout
            </MenuItem>
          </Menu>
        </Box>
      </Toolbar>
    </AppBar>
  );
}
