import "./style.css";
import "./dashboard.css";
export const metadata = {
  title: "落地台 · Landbase",
  description: "从需求调研到应用交付",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
