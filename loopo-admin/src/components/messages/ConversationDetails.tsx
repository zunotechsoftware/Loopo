'use client';

import React, { useState } from 'react';
import { useRouter } from 'next/navigation';
import { usersService } from '@/services/admin.service';
import {
  Box,
  Typography,
  Avatar,
  Button,
  Divider,
  List,
  ListItem,
  Chip,
  Alert,
} from '@mui/material';
import OpenInNewIcon from '@mui/icons-material/OpenInNew';
import StorefrontIcon from '@mui/icons-material/Storefront';
import ReceiptIcon from '@mui/icons-material/Receipt';
import BlockIcon from '@mui/icons-material/Block';
import ReportProblemIcon from '@mui/icons-material/ReportProblem';
import { getRecipientUser, currentAdminId } from '@/utils/chat';

interface ConversationDetailsProps {
  conversation: any | null;
}

export default function ConversationDetails({ conversation }: ConversationDetailsProps) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  if (!conversation) {
    return (
      <Box sx={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', bgcolor: 'background.paper', borderLeft: 1, borderColor: 'divider' }}>
        <Typography variant="body2" color="text.secondary">No details</Typography>
      </Box>
    );
  }

  const me = currentAdminId();
  const sellerId = conversation.product?.sellerId;
  // Every non-admin participant, so in a buyer/seller chat both sides are
  // shown and labelled (previously only participants[1], whoever that was).
  const people: any[] = (conversation.participants || [])
    .map((p: any) => p.user)
    .filter((u: any) => u && u.id !== me);
  if (people.length === 0) people.push(getRecipientUser(conversation));
  const primary = people.find((u) => u.id && u.id !== sellerId) || people[0] || {};

  const nameOf = (u: any) => `${u.firstName || ''} ${u.lastName || ''}`.trim() || u.email || 'Unknown User';
  const roleOf = (u: any) => (sellerId ? (u.id === sellerId ? 'Seller' : 'Buyer') : null);

  // There is no per-user detail page, so "View Profile" opens Users filtered
  // to this person.
  const viewProfile = (u: any) => {
    const q = u.email || u.phone || u.firstName;
    if (q) router.push(`/users?search=${encodeURIComponent(q)}`);
  };

  const blockUser = async (u: any) => {
    if (!u?.id) return;
    if (!window.confirm(`Block ${nameOf(u)}? They will be signed out and unable to use Loopo.`)) return;
    setBusy(true);
    setNotice(null);
    try {
      await usersService.updateStatus(u.id, 'BLOCKED');
      setNotice({ type: 'success', text: `${nameOf(u)} has been blocked.` });
    } catch (err: any) {
      setNotice({ type: 'error', text: err?.response?.data?.message || 'Could not block this user.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Box sx={{ height: '100%', bgcolor: 'background.paper', borderLeft: 1, borderColor: 'divider', overflowY: 'auto' }}>
      <Box sx={{ p: 3 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 2 }}>
          {people.length > 1 ? 'Participants' : 'User Details'}
        </Typography>
        {people.map((u) => (
          <Box key={u.id || 'unknown'} sx={{ mb: 3 }}>
            <Box sx={{ display: 'flex', alignItems: 'center', gap: 2, mb: 2 }}>
              <Avatar src={u.profileImage} sx={{ width: 48, height: 48 }}>{nameOf(u).charAt(0)}</Avatar>
              <Box sx={{ minWidth: 0 }}>
                <Box sx={{ display: 'flex', alignItems: 'center', gap: 1 }}>
                  <Typography variant="subtitle1" sx={{ fontWeight: 'bold' }} noWrap>{nameOf(u)}</Typography>
                  {roleOf(u) && <Chip size="small" label={roleOf(u)} color={roleOf(u) === 'Seller' ? 'primary' : 'default'} />}
                </Box>
                <Typography variant="caption" sx={{ color: 'text.secondary' }}>{u.email}</Typography>
              </Box>
            </Box>
            <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1, mb: 2 }}>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">User ID</Typography>
                <Typography variant="body2" sx={{ fontWeight: 'medium' }}>{u.id ? u.id.slice(0, 8) + '…' : 'N/A'}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">Phone</Typography>
                <Typography variant="body2" sx={{ fontWeight: 'medium' }}>{u.phone || 'N/A'}</Typography>
              </Box>
              <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
                <Typography variant="body2" color="text.secondary">Joined</Typography>
                <Typography variant="body2" sx={{ fontWeight: 'medium' }}>
                  {u.createdAt ? new Date(u.createdAt).toLocaleDateString() : 'N/A'}
                </Typography>
              </Box>
            </Box>
            <Button
              variant="outlined"
              fullWidth
              disabled={!u.email && !u.phone && !u.firstName}
              onClick={() => viewProfile(u)}
              endIcon={<OpenInNewIcon fontSize="small" />}
              sx={{ borderRadius: 2, textTransform: 'none', fontWeight: 'bold' }}
            >
              View Profile
            </Button>
          </Box>
        ))}
      </Box>

      <Divider />

      <Box sx={{ p: 3 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 2 }}>
          Conversation Info
        </Typography>
        <Box sx={{ display: 'flex', flexDirection: 'column', gap: 1.5 }}>
          {conversation.product && (
            <Box sx={{ display: 'flex', justifyContent: 'space-between', gap: 2 }}>
              <Typography variant="body2" color="text.secondary">Product</Typography>
              <Typography variant="body2" sx={{ fontWeight: 'medium', textAlign: 'right' }}>{conversation.product.title}</Typography>
            </Box>
          )}
          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="body2" color="text.secondary">Status</Typography>
            <Typography variant="body2" sx={{ fontWeight: 'medium', textTransform: 'capitalize' }}>
              {conversation.status?.toLowerCase() || (conversation.isUserOnly ? 'No conversation yet' : 'Active')}
            </Typography>
          </Box>
          <Box sx={{ display: 'flex', justifyContent: 'space-between' }}>
            <Typography variant="body2" color="text.secondary">Last Message</Typography>
            <Typography variant="body2" sx={{ fontWeight: 'medium', textAlign: 'right' }}>
              {conversation.lastMessageAt ? new Date(conversation.lastMessageAt).toLocaleString() : 'N/A'}
            </Typography>
          </Box>
        </Box>
      </Box>

      <Divider />

      {/* Quick Actions - these buttons used to have no handlers at all. */}
      <Box sx={{ p: 3 }}>
        <Typography variant="subtitle2" sx={{ fontWeight: 'bold', mb: 1 }}>
          Quick Actions
        </Typography>
        {notice && <Alert severity={notice.type} sx={{ mb: 1 }} onClose={() => setNotice(null)}>{notice.text}</Alert>}
        <List sx={{ p: 0 }}>
          <ListItem disablePadding sx={{ mb: 1 }}>
            <Button
              startIcon={<StorefrontIcon />}
              disabled={!conversation.product?.id && !conversation.productId}
              onClick={() => router.push(`/listings?search=${encodeURIComponent(conversation.product?.id || conversation.productId)}`)}
              sx={{ textTransform: 'none', color: 'text.primary', justifyContent: 'flex-start', width: '100%', px: 1, '&:hover': { bgcolor: 'action.hover' } }}
            >
              View Listing
            </Button>
          </ListItem>
          <ListItem disablePadding sx={{ mb: 1 }}>
            <Button
              startIcon={<ReceiptIcon />}
              disabled={!primary?.email}
              onClick={() => router.push(`/payments?search=${encodeURIComponent(primary.email)}`)}
              sx={{ textTransform: 'none', color: 'text.primary', justifyContent: 'flex-start', width: '100%', px: 1, '&:hover': { bgcolor: 'action.hover' } }}
            >
              View Payments
            </Button>
          </ListItem>
          <ListItem disablePadding sx={{ mb: 1 }}>
            <Button
              startIcon={<BlockIcon />}
              disabled={busy || !primary?.id}
              onClick={() => blockUser(primary)}
              sx={{ textTransform: 'none', color: 'error.main', justifyContent: 'flex-start', width: '100%', px: 1, '&:hover': { bgcolor: 'error.lighter' } }}
            >
              Block {people.length > 1 ? nameOf(primary) : 'User'}
            </Button>
          </ListItem>
          <ListItem disablePadding>
            <Button
              startIcon={<ReportProblemIcon />}
              onClick={() => router.push('/reports')}
              sx={{ textTransform: 'none', color: 'warning.main', justifyContent: 'flex-start', width: '100%', px: 1, '&:hover': { bgcolor: 'warning.lighter' } }}
            >
              View Reports
            </Button>
          </ListItem>
        </List>
      </Box>
    </Box>
  );
}
