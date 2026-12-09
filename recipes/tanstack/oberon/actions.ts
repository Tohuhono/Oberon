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
  OberonClientContextRequestSchema,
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
import { getOberonClientContext } from "@oberoncms/core/provider"
import { createServerFn } from "@tanstack/react-start"

import { adapter } from "./adapter"

const actionHandler = createActionHandler(adapter)

const resolvePath = createServerFn({ method: "GET" })
  .validator(ResolvePathSchema)
  .handler(({ data }) => actionHandler.resolvePath(data))

// Keep loader and action transports together until https://github.com/TanStack/router/issues/7943 is fixed.
export const getCmsContext = createServerFn({ method: "GET" })
  .validator(OberonClientContextRequestSchema)
  .handler(({ data }) =>
    getOberonClientContext({
      adapter,
      path: data.path,
      searchParams: data.searchParams,
    }),
  )

const addImage = createServerFn({ method: "POST" })
  .validator(AddImageSchema)
  .handler(({ data }) => actionHandler.addImage(data))

const addComponent = createServerFn({ method: "POST" })
  .validator(AddComponentSchema)
  .handler(({ data }) => actionHandler.addComponent(data))

const addUser = createServerFn({ method: "POST" })
  .validator(AddUserSchema)
  .handler(({ data }) => actionHandler.addUser(data))

const can = createServerFn({ method: "POST" })
  .validator(CanSchema)
  .handler(({ data }) => actionHandler.can(data))

const changeRole = createServerFn({ method: "POST" })
  .validator(ChangeRoleSchema)
  .handler(({ data }) => actionHandler.changeRole(data))

const deleteImage = createServerFn({ method: "POST" })
  .validator(DeleteImageSchema)
  .handler(({ data }) => actionHandler.deleteImage(data))

const deleteComponent = createServerFn({ method: "POST" })
  .validator(DeleteComponentSchema)
  .handler(({ data }) => actionHandler.deleteComponent(data))

const deleteUser = createServerFn({ method: "POST" })
  .validator(DeleteUserSchema)
  .handler(({ data }) => actionHandler.deleteUser(data))

const getAllImages = createServerFn({ method: "GET" })
  .validator(GetAllImagesSchema)
  .handler(({ data }) => actionHandler.getAllImages(data))

const listComponents = createServerFn({ method: "GET" })
  .validator(ListComponentsSchema)
  .handler(({ data }) => actionHandler.listComponents(data))

const getAllPaths = createServerFn({ method: "GET" })
  .validator(GetAllPathsSchema)
  .handler(({ data }) => actionHandler.getAllPaths(data))

const getAllUsers = createServerFn({ method: "GET" })
  .validator(GetAllUsersSchema)
  .handler(({ data }) => actionHandler.getAllUsers(data))

const getConfig = createServerFn({ method: "GET" })
  .validator(GetConfigSchema)
  .handler(({ data }) => actionHandler.getConfig(data))

const getComponent = createServerFn({ method: "POST" })
  .validator(GetComponentSchema)
  .handler(({ data }) => actionHandler.getComponent(data))

const getRevision = createServerFn({ method: "POST" })
  .validator(GetRevisionSchema)
  .handler(({ data }) => actionHandler.getRevision(data))

const listRevisions = createServerFn({ method: "POST" })
  .validator(ListRevisionsSchema)
  .handler(({ data }) => actionHandler.listRevisions(data))

const saveRevision = createServerFn({ method: "POST" })
  .validator(SaveRevisionSchema)
  .handler(({ data }) => actionHandler.saveRevision(data))

const restoreRevision = createServerFn({ method: "POST" })
  .validator(RestoreRevisionSchema)
  .handler(({ data }) => actionHandler.restoreRevision(data))

const renamePage = createServerFn({ method: "POST" })
  .validator(RenamePageSchema)
  .handler(({ data }) => actionHandler.renamePage(data))

const migrateData = createServerFn({ method: "POST" })
  .validator(MigrateDataSchema)
  .handler(({ data }) => actionHandler.migrateData(data))

const publishComponent = createServerFn({ method: "POST" })
  .validator(PublishComponentSchema)
  .handler(({ data }) => actionHandler.publishComponent(data))

const unpublishComponent = createServerFn({ method: "POST" })
  .validator(UnpublishComponentSchema)
  .handler(({ data }) => actionHandler.unpublishComponent(data))

const createRelease = createServerFn({ method: "POST" })
  .validator(CreateReleaseSchema)
  .handler(({ data }) => actionHandler.createRelease(data))

const getRelease = createServerFn({ method: "POST" })
  .validator(GetReleaseSchema)
  .handler(({ data }) => actionHandler.getRelease(data))

const listReleases = createServerFn({ method: "GET" })
  .validator(ListReleasesSchema)
  .handler(({ data }) => actionHandler.listReleases(data))

const updateRelease = createServerFn({ method: "POST" })
  .validator(UpdateReleaseSchema)
  .handler(({ data }) => actionHandler.updateRelease(data))

const deleteRelease = createServerFn({ method: "POST" })
  .validator(DeleteReleaseSchema)
  .handler(({ data }) => actionHandler.deleteRelease(data))

const publishRelease = createServerFn({ method: "POST" })
  .validator(PublishReleaseSchema)
  .handler(({ data }) => actionHandler.publishRelease(data))

const signIn = createServerFn({ method: "POST" })
  .validator(SignInSchema)
  .handler(({ data }) => actionHandler.signIn(data))

const signOut = createServerFn({ method: "POST" })
  .validator(SignOutSchema)
  .handler(({ data }) => actionHandler.signOut(data))

export const actions = {
  resolvePath: (data) => resolvePath({ data }),
  addImage: (data) => addImage({ data }),
  addComponent: (data) => addComponent({ data }),
  addUser: (data) => addUser({ data }),
  can: (data) => can({ data }),
  changeRole: (data) => changeRole({ data }),
  deleteImage: (data) => deleteImage({ data }),
  deleteComponent: (data) => deleteComponent({ data }),
  deleteUser: (data) => deleteUser({ data }),
  getAllImages: (data) => getAllImages({ data }),
  listComponents: (data) => listComponents({ data }),
  getAllPaths: (data) => getAllPaths({ data }),
  getAllUsers: (data) => getAllUsers({ data }),
  getConfig: (data) => getConfig({ data }),
  getComponent: (data) => getComponent({ data }),
  getRevision: (data) => getRevision({ data }),
  listRevisions: (data) => listRevisions({ data }),
  saveRevision: (data) => saveRevision({ data }),
  restoreRevision: (data) => restoreRevision({ data }),
  renamePage: (data) => renamePage({ data }),
  migrateData: (data) => migrateData({ data }),
  publishComponent: (data) => publishComponent({ data }),
  unpublishComponent: (data) => unpublishComponent({ data }),
  createRelease: (data) => createRelease({ data }),
  getRelease: (data) => getRelease({ data }),
  listReleases: (data) => listReleases({ data }),
  updateRelease: (data) => updateRelease({ data }),
  deleteRelease: (data) => deleteRelease({ data }),
  publishRelease: (data) => publishRelease({ data }),
  signIn: (data) => signIn({ data }),
  signOut: (data) => signOut({ data }),
} satisfies OberonServerActions
