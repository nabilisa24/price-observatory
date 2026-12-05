export default function Loading() {
  return (
    <div className="px-6 pb-20 md:px-10 xl:px-14" aria-busy="true" aria-label="Loading page">
      <div className="pt-12">
        <div className="skeleton h-2.5 w-28" />
        <div className="skeleton mt-5 h-12 w-[min(620px,80%)]" />
        <div className="skeleton mt-3 h-12 w-[min(460px,60%)]" />
        <div className="skeleton mt-6 h-3.5 w-[min(680px,90%)]" />
        <div className="skeleton mt-2 h-3.5 w-[min(540px,75%)]" />
      </div>
      <div className="skeleton mt-12 h-px w-full" />
      <div className="mt-8 grid gap-6 lg:grid-cols-3">
        <div className="skeleton h-24" />
        <div className="skeleton h-24" />
        <div className="skeleton h-24" />
      </div>
      <div className="skeleton mt-10 h-[360px] w-full" />
    </div>
  );
}
