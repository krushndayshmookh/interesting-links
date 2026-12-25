import type { ObjectId } from 'mongodb'

export interface Topic {
  _id?: ObjectId
  name: string
}

export interface Link {
  _id?: ObjectId
  url: string
  title: string
  description?: string
  topics?: { name: string }[]
  createdAt: Date
  updatedAt?: Date
}
