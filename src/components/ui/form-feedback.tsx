import { Alert } from "./alert";

type State = { ok: false; error: string } | { ok: true; message?: string } | null;

/** Result of a server action: an error (announced) or a success message. */
export function FormFeedback({ state }: { state: State }) {
  if (!state) return null;
  if (!state.ok) return <Alert tone="danger">{state.error}</Alert>;
  return state.message ? <Alert tone="success">{state.message}</Alert> : null;
}
