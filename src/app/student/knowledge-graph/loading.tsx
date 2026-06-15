/**
 * 🆕 知识图谱页加载骨架屏
 */
export default function Loading() {
  return (
    <div className="flex h-full animate-pulse">
      {/* 侧边栏 */}
      <div className="w-[280px] border-r p-4 space-y-3">
        <div className="h-5 bg-muted rounded w-1/2" />
        <div className="h-4 bg-muted rounded w-3/4" />
        <div className="space-y-2 mt-4">
          {[...Array(8)].map((_, i) => (
            <div key={i} className="h-10 bg-muted rounded" />
          ))}
        </div>
      </div>
      {/* 图谱区域 */}
      <div className="flex-1">
        <div className="h-full bg-muted/30 rounded-lg m-4" />
      </div>
    </div>
  );
}
