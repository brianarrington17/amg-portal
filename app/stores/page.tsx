import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { StoreHome } from "../_home/store-home";
import { StoreList } from "../_home/store-list";

/** Store Checklists: every store at a glance, or one store's page with ?store=id. */
export default async function StoresPage({ searchParams }: PageProps<"/stores">) {
  const { me, stores } = await getSession();
  if (me.role === "maintenance") redirect("/drive-thru");
  if (!stores.length) redirect("/");
  const sp = await searchParams;
  const store = stores.length === 1 ? stores[0] : stores.find((s) => s.id === sp.store);
  return store ? <StoreHome store={store} /> : <StoreList />;
}
