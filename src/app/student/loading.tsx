/**
 * 🆕 学生工作台加载骨架屏
 */
export default function Loading() {
  return (
    <div className="flex h-full animate-pulse">
      {/* 左侧画像卡片骨架 */}
      <div className="w-[260px] border-r p-4 space-y-4">
        <div className="h-6 bg-muted rounded w-2/3" />
        <div className="h-32 bg-muted rounded-lg" />
        <div className="h-4 bg-muted rounded w-1/2" />
        <div className="space-y-2">
          {[...Array(5)].map((_, i) => (
            <div key={i} className="h-3 bg-muted rounded" style={{ width: `${60 + i * 8}%` }} />
          ))}
        </div>
      </div>
      {/* 中间主区域骨架 */}
      <div className="flex-1 p-4 space-y-4">
        <div className="h-8 bg-muted rounded w-1/3" />
        <div className="h-64 bg-muted rounded-lg" />
        <div className="h-4 bg-muted rounded w-3/4" />
        <div className="h-4 bg-muted rounded w-1/2" />
      </div>
      {/* 右侧工具栏骨架 */}
      <div className="w-[300px] border-l p-4 space-y-4">
        <div className="h-6 bg-muted rounded w-1/2" />
        <div className="h-48 bg-muted rounded-lg" />
        <div className="h-4 bg-muted rounded w-3/4" />
      </div>
    </div>
  );
}
