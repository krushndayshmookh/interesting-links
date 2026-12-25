export interface LinkTopic {
  name: string;
}

export interface SharedLink {
  id: string;
  url: string;
  title: string;
  description: string;
  topics: LinkTopic[];
  createdAt: string;
  user: { username: string };
}

export interface User {
  _id: string;
  username: string;
}

export interface LinkInput {
  url: string;
  title: string;
  description: string;
  topics: LinkTopic[];
}
