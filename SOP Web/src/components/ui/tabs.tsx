import React from 'react';

export interface TabItem<T extends string> {
  id: T;
  label: string;
  icon?: React.ReactNode;
}

export function SegmentedTabs<T extends string>({
  tabs,
  activeTab,
  onChange,
}: {
  tabs: TabItem<T>[];
  activeTab: T;
  onChange: (id: T) => void;
}) {
  return (
    <nav aria-label="Section navigation" className="-mx-4 px-4 sm:mx-0 sm:px-0 overflow-x-auto no-scrollbar pb-1">
      <div
        role="tablist"
        className="flex w-full min-w-max items-center gap-1 rounded-[14px] border border-[var(--border-line)] bg-[var(--bg-secondary)] p-1"
      >
        {tabs.map((tab) => {
          const isActive = tab.id === activeTab;
          return (
            <button
              key={tab.id}
              role="tab"
              type="button"
              aria-selected={isActive}
              onClick={() => onChange(tab.id)}
              className={`min-h-[44px] flex-1 inline-flex items-center justify-center gap-2 rounded-[10px] px-4 py-2 text-sm font-medium whitespace-nowrap cursor-pointer transition-all focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#E8A317] ${
                isActive
                  ? 'bg-[var(--bg-card)] text-[var(--text-ink)] shadow-sm'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-ink)]'
              }`}
            >
              {tab.icon}
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
