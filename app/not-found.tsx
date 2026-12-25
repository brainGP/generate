import Link from "next/link";
export default function NotFound() {
  return <main className="empty" style={{ paddingTop: 120 }}><h1 className="large">Nothing here</h1><p className="read">This lesson was deleted, or it is private to someone else.</p><Link className="solid" href="/">Go to the gallery</Link></main>;
}
