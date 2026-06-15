/**
 * 🆕 教师仪表盘加载骨架屏
 */
export default function Loading() {
  return (
    <div className="container mx-auto py-6 animate-pulse space-y-6">
      {/* 头部 */}
      <div className="flex items-center justify-between">
        <div className="h-8 bg-muted rounded w-48" />
        <div className="h-9 bg-muted rounded w-32" />
      </div>
      {/* 统计卡片 */}
      <div className="grid grid-cols-4 gap-4">
        {[...Array(4)].map((_, i) => (
          <div key={i} className="h-28 bg-muted rounded-xl" />
        ))}
      </div>
      {/* 主内容区 */}
      <div className="grid grid-cols-3 gap-6">
        <div className="col-span-2 h-96 bg-muted rounded-xl" />
        <div className="h-96 bg-muted rounded-xl" />
      </div>
    </div>
  );
}
