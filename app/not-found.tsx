import Link from "next/link";
import { Icon } from "@/components/site/icon";
import { getLang } from "@/lib/i18n/server";

export default async function NotFound() {
  const { t } = await getLang();
  return (
    <main className="state">
      <span><Icon name="image" size={28} /></span>
      <h1 className="large">{t("Nothing here")}</h1>
      <p className="read">{t("This lesson was deleted, or it is private to someone else.")}</p>
      <Link className="solid" href="/"><Icon name="back" />{t("Go to the gallery")}</Link>
    </main>
  );
}
