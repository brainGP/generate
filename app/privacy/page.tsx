import type { Metadata } from "next";
import Link from "next/link";
import { Footer } from "@/components/site/footer";
import { getLang } from "@/lib/i18n/server";
import { keepDays } from "@/lib/lessons";

export async function generateMetadata(): Promise<Metadata> {
  const { t } = await getLang();
  return { title: t("Privacy"), description: t("What Contour keeps, for how long, and how to remove it."), alternates: { canonical: "/privacy" } };
}

const UPDATED = "2026-12-27";
/** Shown only when it looks like an email address, so a typo never prints a broken link. */
const contact = () => { const v = process.env.CONTACT_EMAIL?.trim(); return v && /^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(v) ? v : null; };

/** Every line here describes what the code does. Change it together with the code. */
export default async function Privacy() {
  const { t } = await getLang(), days = keepDays(), email = contact();
  return (
    <>
      <main className="legal">
        <p className="eyebrow">{t("Updated {date}", { date: UPDATED })}</p>
        <h1 className="display">{t("Privacy")}</h1>
        <p className="lede">{t("Contour is made so that what you insert and draw stays yours. This page says what is kept, for how long, and how to remove it.")}</p>

        <section>
          <h2>{t("What is kept")}</h2>
          <ul>
            <li>{t("The pictures you insert and the lessons made from them. Location and camera data are removed from every picture before it is kept.")}</li>
            <li>{t("What you draw on a lesson, on the server too once you have a private code, so it opens on your other devices.")}</li>
            <li>{t("Your private code only as a one-way hash. The code itself is shown to you once and never kept.")}</li>
          </ul>
          <p>{t("There is no account, no email and no password. There is no advertising, analytics or tracking code.")}</p>
        </section>

        <section>
          <h2>{t("Cookies")}</h2>
          <p>{t("Contour uses only the cookies it needs to work:")}</p>
          <ul>
            <li>{t("A random id that ties your lessons to this browser.")}</li>
            <li>{t("Your language, if you choose one.")}</li>
            <li>{t("A sign-in for the people who approve shared pictures.")}</li>
          </ul>
        </section>

        <section>
          <h2>{t("Your internet address")}</h2>
          <p>{t("It is used to count daily limits, so that one visitor cannot use up the site. It is turned into a one-way code that changes every day, and the address itself is never stored.")}</p>
        </section>

        <section>
          <h2>{t("How long it is kept")}</h2>
          <ul>
            <li>{days ? t("A private lesson is deleted {days} days after you last opened it, or four times as long once you have a private code.", { days }) : t("Private lessons are kept until you delete them.")}</li>
            <li>{t("A shared lesson stays until you delete it or make it private again.")}</li>
            <li>{t("Decisions about shared pictures are logged with the reviewer's name for one year.")}</li>
          </ul>
        </section>

        <section>
          <h2>{t("Sharing")}</h2>
          <p>{t("Nothing is public unless you share it. A shared picture is first checked automatically for nudity and faces, and then a person approves it. Anyone can report a shared picture, and three reports take it out of the gallery until it is looked at again.")}</p>
        </section>

        <section>
          <h2>{t("Removing your data")}</h2>
          <ul>
            <li>{t("Delete a lesson on its last page. Its picture and drawings are removed with it, at once.")}</li>
            <li>{t("If you clear this site's cookies without a private code, this browser can no longer open your lessons. They are then deleted on the usual schedule.")}</li>
          </ul>
        </section>

        <section>
          <h2>{t("Where it is kept")}</h2>
          <p>{t("The site runs on Vercel and lessons are stored in a MongoDB database. These services handle the data only to run Contour.")}</p>
        </section>

        {email && (
          <section>
            <h2>{t("Questions")}</h2>
            <p>{t("Write about your data, or about a picture in the gallery, to")} <a href={`mailto:${email}`}>{email}</a></p>
          </section>
        )}
        <p><Link className="plain" href="/">{t("Go to the gallery")}</Link></p>
      </main>
      <Footer />
    </>
  );
}
