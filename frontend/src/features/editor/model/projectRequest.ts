import type { Project, ProjectRequest } from './types'

/**
 * Body of `PUT /api/projects/{id}`, which replaces the whole project.
 * The two settings are passed separately, because they can be newer than the loaded project.
 */
export function buildProjectRequest(
  project: Project,
  { entryPoint, playerConfig }: Pick<Project, 'entryPoint' | 'playerConfig'>,
): ProjectRequest {
  return {
    name: project.name,
    description: project.description ?? undefined,
    entryPoint,
    playerConfig,
    overworldGroupId: project.overworldGroupId,
  }
}
