export interface SharedLink {
  _id: string;
  url: string;
  description: string;
  title: string;
  topics: LinkTopic[];
  createdAt: string;
  user: User | string;
}

export interface LinkTopic {
  _id: string;
  name: string;
}

export type User = {
  _id: string;
  username: string;
  avatarUrl?: string;
} | null
