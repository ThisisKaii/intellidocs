/**
 * The professor workflow (classes, enrolment, submissions, grading, class plagiarism scans) is kept
 * in the code but not shown, so IntelliDocs runs as a document editor. Only a developer can bring it
 * back, by changing this constant; no setting or user can switch it on.
 */
const PROFESSOR_WORKFLOW_SHOWN = false

/** Whether the professor workflow is reachable. The test suites that cover it opt in under Jest only. */
export function professorFeaturesEnabled(): boolean {
  if (process.env.NODE_ENV === 'test' && process.env.PROFESSOR_FEATURES_TEST === 'true') return true
  return PROFESSOR_WORKFLOW_SHOWN
}
