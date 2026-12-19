"use client";

import { useRef, useState } from "react";
import { KeyRound, Loader2, Save, Upload, User } from "lucide-react";
import { toast } from "sonner";
import {
  changeMyPassword,
  updateMyProfile,
  type SerializedMyProfile,
} from "@/app/actions/settings";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useAuth } from "@/lib/auth-context";
import { avatarColor, initials } from "@/lib/format";
import { cn } from "@/lib/utils";

interface ProfileTabProps {
  initialProfile: SerializedMyProfile;
}

export function ProfileTab({ initialProfile }: ProfileTabProps) {
  const { refresh } = useAuth();
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [name, setName] = useState(initialProfile.name);
  const [designation, setDesignation] = useState(initialProfile.designation ?? "");
  const [phone, setPhone] = useState(initialProfile.phone ?? "");
  const [emergencyContact, setEmergencyContact] = useState(
    initialProfile.emergencyContact ?? ""
  );
  const [notes, setNotes] = useState(initialProfile.notes ?? "");
  const [avatarUrl, setAvatarUrl] = useState<string | null>(initialProfile.image);
  const [savingProfile, setSavingProfile] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [savingPassword, setSavingPassword] = useState(false);
  const [hasCredPassword, setHasCredPassword] = useState(
    initialProfile.hasCredentialPassword
  );

  async function handleAvatarChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      toast.error("Avatar image must be under 2 MB.");
      return;
    }

    setUploadingAvatar(true);
    try {
      const fd = new FormData();
      fd.append("file", file);
      fd.append("scope", "AVATAR");
      fd.append("entityId", initialProfile.id);

      const res = await fetch("/api/files/upload", {
        method: "POST",
        body: fd,
        credentials: "include",
      });
      const json = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !json.url) {
        toast.error(json.error || "Failed to upload avatar.");
        return;
      }

      const saveRes = await updateMyProfile({
        name: name.trim() || initialProfile.name,
        designation,
        phone,
        emergencyContact,
        notes,
        image: json.url,
      });

      if (!saveRes.ok) {
        toast.error(saveRes.error);
        return;
      }

      setAvatarUrl(json.url);
      await refresh();
      toast.success("Profile photo updated.");
    } catch {
      toast.error("Could not upload profile photo.");
    } finally {
      setUploadingAvatar(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  async function handleSaveProfile(e: React.FormEvent) {
    e.preventDefault();
    setSavingProfile(true);
    const res = await updateMyProfile({
      name,
      designation,
      phone,
      emergencyContact,
      notes,
      image: avatarUrl,
    });
    setSavingProfile(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    await refresh();
    toast.success("Profile updated successfully.");
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    if (newPassword.length < 8) {
      toast.error("New password must be at least 8 characters.");
      return;
    }
    if (newPassword !== confirmPassword) {
      toast.error("New password and confirmation do not match.");
      return;
    }

    setSavingPassword(true);
    const res = await changeMyPassword({
      currentPassword,
      newPassword,
    });
    setSavingPassword(false);

    if (!res.ok) {
      toast.error(res.error);
      return;
    }

    setCurrentPassword("");
    setNewPassword("");
    setConfirmPassword("");
    setHasCredPassword(true);
    toast.success("Password updated successfully.");
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
      <Card className="lg:col-span-2 bg-card/45 border-border/50 shadow-sm">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <User className="h-4 w-4 text-primary" /> My Profile
          </CardTitle>
          <CardDescription>
            How you appear across CodeNext IT HQ and HR records.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSaveProfile} className="space-y-5">
            <div className="flex flex-col sm:flex-row items-center gap-6 pb-6 border-b border-border/50">
              <div className="relative group">
                <Avatar className="h-24 w-24 border-4 border-muted shadow-lg">
                  {avatarUrl && <AvatarImage src={avatarUrl} className="object-cover" />}
                  <AvatarFallback className={cn("text-2xl font-bold text-white", avatarColor(name || "U"))}>
                    {initials(name || initialProfile.email)}
                  </AvatarFallback>
                </Avatar>
                <Button
                  type="button"
                  size="icon"
                  disabled={uploadingAvatar}
                  onClick={() => fileInputRef.current?.click()}
                  className="absolute bottom-0 right-0 h-8 w-8 rounded-full shadow-md hover:scale-110 transition-transform cursor-pointer"
                  aria-label="Upload avatar"
                >
                  {uploadingAvatar ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Upload className="h-3.5 w-3.5" />
                  )}
                </Button>
                <Input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  onChange={handleAvatarChange}
                  className="hidden"
                />
              </div>
              <div className="text-center sm:text-left space-y-1">
                <div className="text-xl font-bold">{name || initialProfile.name}</div>
                <div className="text-sm text-muted-foreground">{initialProfile.email}</div>
                <div className="flex flex-wrap justify-center sm:justify-start gap-1.5 pt-1">
                  {initialProfile.roles.map((role) => (
                    <Badge
                      key={role}
                      variant="secondary"
                      className="capitalize text-xs bg-primary/10 text-primary border border-primary/20"
                    >
                      {role.replace(/_/g, " ")}
                    </Badge>
                  ))}
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-name">Full Name</Label>
                <Input
                  id="profile-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Ismail Ahmed"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-designation">Designation</Label>
                <Input
                  id="profile-designation"
                  value={designation}
                  onChange={(e) => setDesignation(e.target.value)}
                  placeholder="e.g. Lead Full-Stack Engineer"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <Label htmlFor="profile-phone">Phone</Label>
                <Input
                  id="profile-phone"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="e.g. +880 17XX-XXXXXX"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="profile-emergency">Emergency Contact</Label>
                <Input
                  id="profile-emergency"
                  value={emergencyContact}
                  onChange={(e) => setEmergencyContact(e.target.value)}
                  placeholder="e.g. Family Member (+880 18XX-XXXXXX)"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="profile-notes">Bio / Notes</Label>
              <Textarea
                id="profile-notes"
                rows={3}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="e.g. Core responsibilities, skills, or contact preferences..."
              />
            </div>

            <Button
              type="submit"
              disabled={savingProfile}
              className="shadow-elegant gradient-primary cursor-pointer"
            >
              {savingProfile ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <Save className="h-4 w-4 mr-2" />
              )}
              Save Profile Changes
            </Button>
          </form>
        </CardContent>
      </Card>

      <Card className="bg-card/45 border-border/50 shadow-sm h-fit">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-lg">
            <KeyRound className="h-4 w-4 text-primary" /> Security & Password
          </CardTitle>
          <CardDescription>
            {hasCredPassword
              ? "Update your Better Auth sign-in password."
              : "Set a password to sign in with email and password."}
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleChangePassword} className="space-y-4">
            {hasCredPassword && (
              <div className="space-y-1.5">
                <Label htmlFor="current-password">Current Password</Label>
                <Input
                  id="current-password"
                  type="password"
                  required
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  placeholder="Enter your current password"
                />
              </div>
            )}
            <div className="space-y-1.5">
              <Label htmlFor="new-password">New Password</Label>
              <Input
                id="new-password"
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder="Minimum 8 characters"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="confirm-password">Confirm New Password</Label>
              <Input
                id="confirm-password"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter your new password"
              />
            </div>
            <Button
              type="submit"
              variant="outline"
              disabled={savingPassword}
              className="w-full cursor-pointer"
            >
              {savingPassword ? (
                <Loader2 className="h-4 w-4 animate-spin mr-2" />
              ) : (
                <KeyRound className="h-4 w-4 mr-2" />
              )}
              Update Password
            </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
