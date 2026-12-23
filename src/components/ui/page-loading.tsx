import { Loader } from "./loader";

/** What every `loading.tsx` renders: the shell stays, only the content area shows the loader. */
export function PageLoading() {
  return <Loader />;
}
