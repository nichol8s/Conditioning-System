export function VertexLogo({ compact = false }: { compact?: boolean }) {
  return (
    <span className="brand">
      <img width="34" height="30" alt="" src="/vertex.svg" />
      {!compact && "VERTEX"}
    </span>
  );
}
