import { BACKYARD_VIEW, lotState } from '../game/lawn.js'

/**
 * Backyard props stub — reference lot has no house. Kept so index.js can
 * sync/dispose without a special case; mesh list is empty.
 */
export function createBackyardProps({ scene }) {
  const root = { visible: false }

  function sync(view) {
    root.visible = false
    void view
    void BACKYARD_VIEW
    void scene
  }

  function dispose() {}

  return {
    root,
    sync,
    dispose,
    houseXZ: { x: 0, z: 0 },
    get fenceZ() { return lotState.driveMinZ },
    get roadInnerX() { return lotState.kerbMaxX },
  }
}
