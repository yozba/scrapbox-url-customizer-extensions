/**
 * Centralized Cosense UserScript helpers.
 *
 * Keep the version aligned across the REST and procedure entry points.
 */
export {
  getGyazoToken,
  getProject,
  getTweetInfo,
} from "jsr:@cosense/std@^0.33.0/rest";
export { uploadToGCS } from "jsr:@cosense/std@^0.33.0/unstable-procedure";
