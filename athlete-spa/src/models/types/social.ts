// Social-related types
import { Timestamp } from 'mongodb';
import { PersonalRecord } from './workout';

export interface SocialProfile {
  id: string;
  ownerId: string;
  nickname: string;
  avatarUrl?: string;
  bio?: string;
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}

export interface SocialPost {
  id: string;
  authorId: string;
  authorNickname: string;
  authorAvatarUrl?: string;
  /** The photo, or the cover frame of a video (absent when no frame could be captured). */
  imageUrl?: string;
  /** Set for video posts only. */
  videoUrl?: string;
  description?: string;
  likes: string[];
  createdAt: Timestamp;
  updatedAt?: Timestamp;
}

export interface PublicProfileData {
  id: string;
  ownerId: string;
  nickname: string;
  avatarUrl?: string;
  bio?: string;
  role: 'athlete' | 'trainer' | 'admin';
  personalRecords: PersonalRecord[];
  totalWorkouts: number;
  memberSince: Timestamp;
}