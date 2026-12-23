import { redirect } from "next/navigation";
import { getSession } from "@/lib/session";
import { Nav } from "./nav";
import { StoreHome } from "./_home/store-home";
import { StoreList } from "./_home/store-list";

/** Home: a manager lands on their location's page; people with several stores start from the list. */
export default async function Home({ searchParams }: PageProps<"/">) {
  const { me, stores } = await getSession();
  if (me.role === "maintenance") redirect("/drive-thru");
  const sp = await searchParams;
  const store = stores.length === 1 ? stores[0] : stores.find((s) => s.id === sp.store);
  if (store) return <StoreHome store={store} />;
  if (stores.length) return <StoreList />;
  return (
    <div className="page">
      <Nav me={me} active="home" />
      <main className="wrap"><h1>Welcome</h1><p className="card">No store is assigned to your login yet. Ask the Support Center to add your store.</p></main>
    </div>
  );
}
