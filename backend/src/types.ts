import { ObjectId } from 'mongodb'

export interface User {
  _id?: ObjectId
  githubId: string
  username: string
  avatarUrl?: string
  createdAt: Date
}

export interface Topic {
  _id?: ObjectId
  name: string
}

export interface Link {
  _id?: ObjectId
  url: string
  title: string
  description?: string
  user?: ObjectId | User | string
  topics?: ObjectId[] | Topic[] | string[]
  createdAt: Date
}

export interface JWTPayload {
  _id: ObjectId | string
  username: string
}
