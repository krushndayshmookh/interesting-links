export interface SharedLink {
  id: string;
  url: string;
  description: string;
  title: string;
  tags: LinkTag[];
  createdAt: string;
}

export interface LinkTag {
  id: string;
  name: string;
}
