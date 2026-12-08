import React, { useState, useEffect } from 'react';
import {
  Dialog,
  DialogTitle,
  DialogContent,
  DialogActions,
  TextField,
  Button,
  FormControl,
  InputLabel,
  Select,
  MenuItem,
  Alert,
  Box,
  CircularProgress
} from '@mui/material';
import { AdminUser } from '@/types';
import { usersService, rolesService } from '@/services/admin.service';

interface UserDialogProps {
  open: boolean;
  onClose: () => void;
  onSaved: () => void;
  user: AdminUser | null;
}

export default function UserDialog({ open, onClose, onSaved, user }: UserDialogProps) {
  const isEditing = !!user;

  const [formData, setFormData] = useState({
    firstName: '',
    lastName: '',
    email: '',
    phone: '',
    password: '',
    role: 'USER',
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [roles, setRoles] = useState<{ id: string; name: string }[]>([]);

  // Load the real role list (including any custom roles created under
  // Roles & Permissions) instead of a hardcoded USER/ADMIN/SUPER_ADMIN
  // dropdown - a custom role was otherwise unassignable to any user here.
  useEffect(() => {
    if (open) {
      rolesService.getAll()
        .then((res) => setRoles(Array.isArray(res.data?.data) ? res.data.data : []))
        .catch((err) => console.error('Failed to load roles', err));
    }
  }, [open]);

  useEffect(() => {
    if (open && user) {
      const roleNames = user.roles?.map((r) => r.role.name) ?? [];
      const primaryRole = roleNames.includes('SUPER_ADMIN') ? 'SUPER_ADMIN' :
                          roleNames.includes('ADMIN') ? 'ADMIN' :
                          roleNames[0] || 'USER';
      setFormData({
        firstName: user.firstName ?? '',
        lastName: user.lastName ?? '',
        email: user.email ?? '',
        phone: user.phone ?? '',
        password: '',
        role: primaryRole,
      });
    } else if (open && !user) {
      setFormData({
        firstName: '',
        lastName: '',
        email: '',
        phone: '',
        password: '',
        role: 'USER',
      });
    }
    setError(null);
    setFieldErrors({});
  }, [open, user]);

  const handleChange = (field: string) => (e: any) => {
    setFormData((prev) => ({ ...prev, [field]: e.target.value }));
    // Clear that field's error as soon as the user edits it.
    setFieldErrors((prev) => {
      if (!prev[field]) return prev;
      const next = { ...prev };
      delete next[field];
      return next;
    });
  };

  // Field-level validation. Previously only the browser's `required` check
  // ran, so whitespace-only names, malformed phone numbers and bad emails
  // reached the API and came back as a generic "Validation failed".
  const validate = (): boolean => {
    const e: Record<string, string> = {};
    const name = /^[A-Za-z][A-Za-z .'-]*$/;
    if (!formData.firstName.trim()) e.firstName = 'First name is required';
    else if (formData.firstName.trim().length < 2) e.firstName = 'At least 2 characters';
    else if (!name.test(formData.firstName.trim())) e.firstName = 'Letters, spaces, . \' - only';
    if (!formData.lastName.trim()) e.lastName = 'Last name is required';
    else if (!name.test(formData.lastName.trim())) e.lastName = 'Letters, spaces, . \' - only';
    if (!formData.email.trim()) e.email = 'Email is required';
    else if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(formData.email.trim())) e.email = 'Enter a valid email address';
    if (formData.phone.trim() && !/^\+?[0-9]{10,15}$/.test(formData.phone.trim().replace(/[\s-]/g, ''))) {
      e.phone = 'Enter 10-15 digits, optionally starting with +';
    }
    if (!isEditing) {
      if (!formData.password) e.password = 'Password is required';
      else if (formData.password.length < 8) e.password = 'Minimum 8 characters';
      else if (!/[A-Za-z]/.test(formData.password) || !/[0-9]/.test(formData.password)) {
        e.password = 'Use at least one letter and one number';
      }
    }
    if (!formData.role) e.role = 'Select a role';
    setFieldErrors(e);
    return Object.keys(e).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validate()) return;
    setLoading(true);
    setError(null);

    try {
      const payload: any = {
        firstName: formData.firstName.trim(),
        lastName: formData.lastName.trim(),
        email: formData.email.trim().toLowerCase(),
        phone: formData.phone.trim() ? formData.phone.trim().replace(/[\s-]/g, '') : undefined,
        roles: [formData.role],
      };

      if (!isEditing) {
        payload.password = formData.password;
        await usersService.create(payload);
      } else {
        await usersService.update(user!.id, payload);
      }

      onSaved();
      onClose();
    } catch (err: any) {
      const data = err?.response?.data;
      setError(
        (Array.isArray(data?.errors) && data.errors.length > 0 && data.errors.join('. ')) ||
        (Array.isArray(data?.message) ? data.message.join('. ') : data?.message) ||
        err.message || 'An error occurred',
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onClose={onClose} fullWidth maxWidth="sm">
      <DialogTitle sx={{ fontWeight: 600 }}>
        {isEditing ? 'Edit User' : 'Add New User'}
      </DialogTitle>
      
      <form onSubmit={handleSubmit} noValidate>
        <DialogContent dividers sx={{ display: 'flex', flexDirection: 'column', gap: 2.5 }}>
          {error && <Alert severity="error">{error}</Alert>}
          
          <Box sx={{ display: 'flex', gap: 2 }}>
            <TextField
              label="First Name"
              required
              fullWidth
              size="small"
              value={formData.firstName}
              onChange={handleChange('firstName')}
              error={!!fieldErrors.firstName}
              helperText={fieldErrors.firstName}
              slotProps={{ htmlInput: { maxLength: 50 } }}
            />
            <TextField
              label="Last Name"
              required
              fullWidth
              size="small"
              value={formData.lastName}
              onChange={handleChange('lastName')}
              error={!!fieldErrors.lastName}
              helperText={fieldErrors.lastName}
              slotProps={{ htmlInput: { maxLength: 50 } }}
            />
          </Box>
          
          <TextField
            label="Email Address"
            type="email"
            required
            fullWidth
            size="small"
            value={formData.email}
            onChange={handleChange('email')}
            error={!!fieldErrors.email}
            helperText={fieldErrors.email}
          />
          
          <TextField
            label="Phone Number"
            fullWidth
            size="small"
            value={formData.phone}
            onChange={handleChange('phone')}
            placeholder="+919876543210"
            error={!!fieldErrors.phone}
            helperText={fieldErrors.phone || 'Optional'}
          />
          
          {!isEditing && (
            <TextField
              label="Password"
              type="password"
              required
              fullWidth
              size="small"
              value={formData.password}
              onChange={handleChange('password')}
              error={!!fieldErrors.password}
              helperText={fieldErrors.password || 'Minimum 8 characters, with a letter and a number'}
            />
          )}

          <FormControl fullWidth size="small">
            <InputLabel>Role</InputLabel>
            <Select
              label="Role"
              value={formData.role}
              onChange={handleChange('role')}
            >
              {roles.map((r) => (
                <MenuItem key={r.id} value={r.name}>
                  {r.name.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase())}
                </MenuItem>
              ))}
            </Select>
          </FormControl>

        </DialogContent>
        <DialogActions sx={{ p: 2, bgcolor: '#f8fafc' }}>
          <Button onClick={onClose} color="inherit" disabled={loading}>
            Cancel
          </Button>
          <Button 
            type="submit" 
            variant="contained" 
            disabled={loading}
            startIcon={loading && <CircularProgress size={16} />}
          >
            {isEditing ? 'Save Changes' : 'Create User'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
