import {
  AddImageSchema,
  AddComponentSchema,
  AddUserSchema,
  CanSchema,
  ChangeRoleSchema,
  CreateReleaseSchema,
  DeleteImageSchema,
  DeleteComponentSchema,
  DeleteReleaseSchema,
  DeleteUserSchema,
  GetAllImagesSchema,
  ListComponentsSchema,
  ListReleasesSchema,
  ListRevisionsSchema,
  GetAllPathsSchema,
  GetAllUsersSchema,
  GetConfigSchema,
  GetComponentSchema,
  GetReleaseSchema,
  GetRevisionSchema,
  MigrateDataSchema,
  PublishComponentSchema,
  PublishReleaseSchema,
  RenamePageSchema,
  ResolvePathSchema,
  RestoreRevisionSchema,
  SaveRevisionSchema,
  SignInSchema,
  SignOutSchema,
  UnpublishComponentSchema,
  UpdateReleaseSchema,
  type OberonServerActions,
} from "@oberoncms/core"
import { createActionHandler } from "@oberoncms/core/adapter"

import { adapter } from "./adapter"

const actionHandler = createActionHandler(adapter)

export const actions = {
  resolvePath: async (data) => {
    "use server"
    return actionHandler.resolvePath(ResolvePathSchema.parse(data))
  },
  addImage: async (data) => {
    "use server"
    return actionHandler.addImage(AddImageSchema.parse(data))
  },
  addComponent: async (data) => {
    "use server"
    return actionHandler.addComponent(AddComponentSchema.parse(data))
  },
  addUser: async (data) => {
    "use server"
    return actionHandler.addUser(AddUserSchema.parse(data))
  },
  can: async (data) => {
    "use server"
    return actionHandler.can(CanSchema.parse(data))
  },
  changeRole: async (data) => {
    "use server"
    return actionHandler.changeRole(ChangeRoleSchema.parse(data))
  },
  deleteImage: async (data) => {
    "use server"
    return actionHandler.deleteImage(DeleteImageSchema.parse(data))
  },
  deleteComponent: async (data) => {
    "use server"
    return actionHandler.deleteComponent(DeleteComponentSchema.parse(data))
  },
  deleteUser: async (data) => {
    "use server"
    return actionHandler.deleteUser(DeleteUserSchema.parse(data))
  },
  getAllImages: async (data) => {
    "use server"
    return actionHandler.getAllImages(GetAllImagesSchema.parse(data))
  },
  listComponents: async (data) => {
    "use server"
    return actionHandler.listComponents(ListComponentsSchema.parse(data))
  },
  getAllPaths: async (data) => {
    "use server"
    return actionHandler.getAllPaths(GetAllPathsSchema.parse(data))
  },
  getAllUsers: async (data) => {
    "use server"
    return actionHandler.getAllUsers(GetAllUsersSchema.parse(data))
  },
  getConfig: async (data) => {
    "use server"
    return actionHandler.getConfig(GetConfigSchema.parse(data))
  },
  getComponent: async (data) => {
    "use server"
    return actionHandler.getComponent(GetComponentSchema.parse(data))
  },
  getRevision: async (data) => {
    "use server"
    return actionHandler.getRevision(GetRevisionSchema.parse(data))
  },
  listRevisions: async (data) => {
    "use server"
    return actionHandler.listRevisions(ListRevisionsSchema.parse(data))
  },
  saveRevision: async (data) => {
    "use server"
    return actionHandler.saveRevision(SaveRevisionSchema.parse(data))
  },
  restoreRevision: async (data) => {
    "use server"
    return actionHandler.restoreRevision(RestoreRevisionSchema.parse(data))
  },
  renamePage: async (data) => {
    "use server"
    return actionHandler.renamePage(RenamePageSchema.parse(data))
  },
  migrateData: async (data) => {
    "use server"
    return actionHandler.migrateData(MigrateDataSchema.parse(data))
  },
  publishComponent: async (data) => {
    "use server"
    return actionHandler.publishComponent(PublishComponentSchema.parse(data))
  },
  unpublishComponent: async (data) => {
    "use server"
    return actionHandler.unpublishComponent(UnpublishComponentSchema.parse(data))
  },
  createRelease: async (data) => {
    "use server"
    return actionHandler.createRelease(CreateReleaseSchema.parse(data))
  },
  getRelease: async (data) => {
    "use server"
    return actionHandler.getRelease(GetReleaseSchema.parse(data))
  },
  listReleases: async (data) => {
    "use server"
    return actionHandler.listReleases(ListReleasesSchema.parse(data))
  },
  updateRelease: async (data) => {
    "use server"
    return actionHandler.updateRelease(UpdateReleaseSchema.parse(data))
  },
  deleteRelease: async (data) => {
    "use server"
    return actionHandler.deleteRelease(DeleteReleaseSchema.parse(data))
  },
  publishRelease: async (data) => {
    "use server"
    return actionHandler.publishRelease(PublishReleaseSchema.parse(data))
  },
  signIn: async (data) => {
    "use server"
    return actionHandler.signIn(SignInSchema.parse(data))
  },
  signOut: async (data) => {
    "use server"
    return actionHandler.signOut(SignOutSchema.parse(data))
  },
} satisfies OberonServerActions
