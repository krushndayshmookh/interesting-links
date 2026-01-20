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

export interface User {
  _id: string;
  username: string;
  avatarUrl?: string;
}
