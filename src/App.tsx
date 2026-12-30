import { useState } from 'react';
import {
  BarChart3,
  Bell,
  Boxes,
  Check,
  Database,
  Globe,
  Grid2x2,
  HelpCircle,
  Home,
  LayoutDashboard,
  Lock,
  Menu,
  Monitor,
  Package,
  Palette,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  Smartphone,
  Store,
  Tag,
  Users,
} from 'lucide-react';
import {
  FONT_OPTIONS,
  MIGRATIONS,
  PHASES,
  THEME_LIST,
  THEME_PRESETS,
  type FontKey,
  type ThemeKey,
} from './previewData';
import { StorefrontPreview, type PreviewConfig } from './StorefrontPreview';

type MainTab = 'storefront' | 'merchant' | 'status';

const MERCHANT_NAV = [
  { id: 'overview', label: 'Dashboard', icon: LayoutDashboard, status: 'Live in /storepilot' },
  { id: 'store', label: 'My Store', icon: Store, status: 'Phase 2–3' },
  { id: 'builder', label: 'Storefront', icon: Palette, status: 'Phase 4' },
  { id: 'products', label: 'Products', icon: Package, status: 'Phase 5' },
  { id: 'inventory', label: 'Inventory', icon: Boxes, status: 'Phase 5' },
  { id: 'categories', label: 'Categories', icon: Tag, status: 'Phase 5' },
  { id: 'team', label: 'Team & Staff', icon: Users, status: 'Phase 2–3' },
  { id: 'analytics', label: 'Analytics', icon: BarChart3, status: 'Phase 3' },
  { id: 'domains', label: 'Domains & Email', icon: Globe, status: 'Planned' },
  { id: 'settings', label: 'Settings', icon: Settings, status: 'Phase 2–3' },
];

export default function App() {
  const [tab, setTab] = useState<MainTab>('storefront');
  const [themeKey, setThemeKey] = useState<ThemeKey>('modern-minimal');
  const [viewport, setViewport] = useState<'desktop' | 'mobile'>('desktop');
  const [merchantSection, setMerchantSection] = useState('products');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const initialPreset = THEME_PRESETS['modern-minimal'];
  const [config, setConfig] = useState<PreviewConfig>({
    storeName: 'StorePilot Demo',
    primary: initialPreset.defaultColors.primary,
    secondary: initialPreset.defaultColors.secondary,
    background: initialPreset.defaultColors.background,
    font: initialPreset.defaultFont,
    eyebrow: initialPreset.defaultHero.eyebrow,
    heading: initialPreset.defaultHero.heading,
    subheading: initialPreset.defaultHero.subheading,
    ctaLabel: initialPreset.defaultHero.ctaLabel,
    promoText: 'Free StorePilot storefront theme — ready to customize',
    aboutHeading: 'About Your Brand',
    aboutBody:
      'Share your story, values, and shipping details. Published storefronts pull real data directly from your StorePilot merchant dashboard.',
    showPromo: true,
    showHero: true,
    showProducts: true,
    showAbout: true,
  });

  function selectTheme(next: ThemeKey) {
    const preset = THEME_PRESETS[next];
    setThemeKey(next);
    setConfig((prev) => ({
      ...prev,
      primary: preset.defaultColors.primary,
      secondary: preset.defaultColors.secondary,
      background: preset.defaultColors.background,
      font: preset.defaultFont,
      eyebrow: preset.defaultHero.eyebrow,
      heading: preset.defaultHero.heading,
      subheading: preset.defaultHero.subheading,
      ctaLabel: preset.defaultHero.ctaLabel,
    }));
  }

  return (
    <div className="min-h-screen bg-[#F6F8F6] text-[#10241D] lg:flex">
      {/* Persistent Deep Forest-Green Desktop Sidebar (matches reference UI/UX) */}
      <aside className="hidden lg:fixed lg:inset-y-0 lg:left-0 lg:z-30 lg:flex lg:w-64 lg:flex-col bg-[#13382C] text-white">
        <div className="flex h-16 items-center gap-3 px-5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-white text-[#13382C] font-bold text-sm shadow-xs">
            SP
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold tracking-tight text-white">StorePilot</p>
            <p className="truncate text-[11px] text-white/65">Benny Digital Access</p>
          </div>
        </div>

        <nav className="mt-2 flex-1 space-y-1 overflow-y-auto px-3 py-2" aria-label="Primary preview navigation">
          {[
            { id: 'storefront' as const, label: 'Storefront Preview', icon: Store },
            { id: 'merchant' as const, label: 'Merchant App', icon: LayoutDashboard },
            { id: 'status' as const, label: 'Project Status', icon: ShieldCheck },
          ].map((item) => {
            const Icon = item.icon;
            const active = tab === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#265343] text-white'
                    : 'text-white/75 hover:bg-white/10 hover:text-white'
                }`}
              >
                <Icon className="h-4 w-4 shrink-0" />
                {item.label}
              </button>
            );
          })}

          <div className="pt-5">
            <p className="px-3.5 pb-2 text-[10px] font-semibold uppercase tracking-widest text-white/45">
              Merchant Modules
            </p>
            <div className="space-y-0.5">
              {MERCHANT_NAV.slice(0, 7).map((item) => {
                const Icon = item.icon;
                const active = tab === 'merchant' && merchantSection === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab('merchant');
                      setMerchantSection(item.id);
                    }}
                    className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2 text-left text-xs font-medium transition-colors ${
                      active
                        ? 'bg-[#265343] text-white'
                        : 'text-white/70 hover:bg-white/10 hover:text-white'
                    }`}
                  >
                    <Icon className="h-4 w-4 shrink-0" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </div>
        </nav>

        <div className="border-t border-white/10 p-4">
          <div className="flex items-start gap-2.5 rounded-xl bg-white/8 px-3 py-2.5 text-xs text-white/80">
            <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#86EFAC]" />
            <div>
              <p className="font-medium text-white">Visual Preview Mode</p>
              <p className="mt-0.5 text-[11px] text-white/65">
                Live Next.js + Supabase app is in /storepilot/
              </p>
            </div>
          </div>
        </div>
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileMenuOpen ? (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/45"
            onClick={() => setMobileMenuOpen(false)}
          />
          <aside className="relative z-10 flex w-72 max-w-[82vw] flex-col bg-[#13382C] p-4 text-white">
            <div className="mb-5 flex items-center gap-2.5 px-1">
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-white text-xs font-bold text-[#13382C]">
                SP
              </div>
              <span className="text-sm font-semibold">StorePilot</span>
            </div>
            <div className="space-y-1">
              {MERCHANT_NAV.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setTab('merchant');
                      setMerchantSection(item.id);
                      setMobileMenuOpen(false);
                    }}
                    className="flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm text-white/85 hover:bg-white/10"
                  >
                    <Icon className="h-4 w-4" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          </aside>
        </div>
      ) : null}

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col lg:pl-64">
        {/* Top App Bar matching reference */}
        <header className="sticky top-0 z-20 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white px-4 sm:px-6">
          <div className="flex min-w-0 items-center gap-3">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              className="inline-flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-700 lg:hidden"
              aria-label="Open menu"
            >
              <Menu className="h-4 w-4" />
            </button>
            <h1 className="truncate text-lg font-semibold tracking-tight text-[#10241D]">
              {tab === 'storefront'
                ? 'Storefront'
                : tab === 'merchant'
                  ? 'Merchant Workspace'
                  : 'Project Status'}
            </h1>
          </div>

          <div className="hidden max-w-md flex-1 items-center gap-2 rounded-full border border-slate-200 bg-[#F6F8F6] px-4 py-2 text-xs text-slate-500 md:flex">
            <Search className="h-3.5 w-3.5" />
            <span>Search products, themes, or modules</span>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setTab(tab === 'storefront' ? 'merchant' : 'storefront')}
              className="hidden h-9 items-center gap-1.5 rounded-full border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 sm:inline-flex"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {tab === 'storefront' ? 'Open Merchant' : 'View Storefront'}
            </button>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full border border-slate-200 text-slate-600">
              <Bell className="h-4 w-4" />
            </span>
            <span className="inline-flex h-9 w-9 items-center justify-center rounded-full bg-[#13382C] text-xs font-semibold text-white">
              SP
            </span>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 p-4 pb-24 sm:p-6 lg:p-8 lg:pb-10">
          {tab === 'storefront' ? (
            <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
              {/* Theme & Style Customizer */}
              <aside className="space-y-5 rounded-2xl border border-slate-200/80 bg-white p-5 xl:col-span-4">
                <div>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Storefront Themes (6)
                  </h2>
                  <div className="mt-3 space-y-2">
                    {THEME_LIST.map((preset) => {
                      const active = preset.key === themeKey;
                      return (
                        <button
                          key={preset.key}
                          type="button"
                          onClick={() => selectTheme(preset.key)}
                          className={`flex w-full items-start justify-between gap-3 rounded-xl border p-3 text-left transition-colors ${
                            active
                              ? 'border-[#13382C] bg-[#EEF4F1]'
                              : 'border-slate-200 hover:border-slate-300'
                          }`}
                        >
                          <div>
                            <p className="text-sm font-semibold text-[#10241D]">{preset.name}</p>
                            <p className="mt-0.5 text-xs text-slate-500">{preset.tagline}</p>
                          </div>
                          <div className="flex shrink-0 items-center gap-1.5">
                            <span
                              className="h-4 w-4 rounded-full border border-black/10"
                              style={{ backgroundColor: preset.defaultColors.primary }}
                            />
                            {active ? <Check className="h-4 w-4 text-[#13382C]" /> : null}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-3 border-t border-slate-100 pt-4">
                  <label className="text-xs font-medium text-slate-700">
                    Primary
                    <input
                      type="color"
                      value={config.primary}
                      onChange={(e) => setConfig((p) => ({ ...p, primary: e.target.value }))}
                      className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-slate-200 p-0.5"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    Secondary
                    <input
                      type="color"
                      value={config.secondary}
                      onChange={(e) => setConfig((p) => ({ ...p, secondary: e.target.value }))}
                      className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-slate-200 p-0.5"
                    />
                  </label>
                  <label className="text-xs font-medium text-slate-700">
                    Canvas
                    <input
                      type="color"
                      value={config.background}
                      onChange={(e) => setConfig((p) => ({ ...p, background: e.target.value }))}
                      className="mt-1 h-9 w-full cursor-pointer rounded-lg border border-slate-200 p-0.5"
                    />
                  </label>
                </div>

                <div className="space-y-3 border-t border-slate-100 pt-4">
                  <label className="block text-xs font-medium text-slate-700">
                    Store Name
                    <input
                      type="text"
                      value={config.storeName}
                      onChange={(e) => setConfig((p) => ({ ...p, storeName: e.target.value }))}
                      className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    Typography
                    <select
                      value={config.font}
                      onChange={(e) => setConfig((p) => ({ ...p, font: e.target.value as FontKey }))}
                      className="mt-1 block w-full rounded-xl border border-slate-200 bg-white px-3 py-2 text-sm"
                    >
                      {FONT_OPTIONS.map((f) => (
                        <option key={f.value} value={f.value}>
                          {f.label}
                        </option>
                      ))}
                    </select>
                  </label>
                  <label className="block text-xs font-medium text-slate-700">
                    Hero Heading
                    <input
                      type="text"
                      value={config.heading}
                      onChange={(e) => setConfig((p) => ({ ...p, heading: e.target.value }))}
                      className="mt-1 block w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                    />
                  </label>
                </div>

                <div className="space-y-2 border-t border-slate-100 pt-4">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-500">
                    Visible Sections
                  </p>
                  {(
                    [
                      ['showPromo', 'Promo banner'],
                      ['showHero', 'Hero card'],
                      ['showProducts', 'Product shelf'],
                      ['showAbout', 'About card'],
                    ] as const
                  ).map(([key, label]) => (
                    <label key={key} className="flex items-center gap-2.5 text-sm text-slate-700">
                      <input
                        type="checkbox"
                        checked={config[key]}
                        onChange={(e) => setConfig((p) => ({ ...p, [key]: e.target.checked }))}
                        className="h-4 w-4 rounded border-slate-300 accent-[#13382C]"
                      />
                      {label}
                    </label>
                  ))}
                </div>
              </aside>

              {/* Desktop / Mobile Storefront Live Frame */}
              <section className="overflow-hidden rounded-2xl border border-slate-200/80 bg-[#EBF0EC] xl:col-span-8">
                <div className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-2.5">
                  <span className="text-xs font-medium text-slate-600">
                    {THEME_PRESETS[themeKey].name} ·{' '}
                    {viewport === 'mobile' ? 'Mobile Web App (Footer Nav)' : 'Desktop View'}
                  </span>
                  <div className="flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 p-0.5">
                    <button
                      type="button"
                      onClick={() => setViewport('desktop')}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                        viewport === 'desktop'
                          ? 'bg-[#13382C] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Monitor className="h-3.5 w-3.5" /> Desktop
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewport('mobile')}
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ${
                        viewport === 'mobile'
                          ? 'bg-[#13382C] text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Smartphone className="h-3.5 w-3.5" /> Mobile
                    </button>
                  </div>
                </div>

                <div className="flex justify-center overflow-auto p-4 sm:p-6">
                  <div
                    className={`w-full overflow-hidden border border-slate-300/70 bg-white shadow-md transition-all ${
                      viewport === 'mobile'
                        ? 'max-w-[380px] rounded-[28px] border-[6px] border-slate-900'
                        : 'max-w-full rounded-2xl'
                    }`}
                  >
                    <StorefrontPreview
                      themeKey={themeKey}
                      config={config}
                      isMobileViewport={viewport === 'mobile'}
                    />
                  </div>
                </div>
              </section>
            </div>
          ) : tab === 'merchant' ? (
            <div className="space-y-6">
              <div className="flex flex-wrap items-center justify-between gap-4 rounded-2xl border border-slate-200/80 bg-white p-5">
                <div>
                  <h2 className="text-xl font-semibold tracking-tight text-[#10241D]">
                    {MERCHANT_NAV.find((m) => m.id === merchantSection)?.label ?? 'Dashboard'}
                  </h2>
                  <p className="mt-1 text-xs text-slate-500">
                    Matches the deep forest-green sidebar + mobile bottom footer navigation implemented in{' '}
                    <code className="font-mono">/storepilot/src/components/layouts/dashboard-shell-client.tsx</code>.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-[#E3EFE8] px-3 py-1 text-xs font-medium text-[#13382C]">
                  <Database className="h-3.5 w-3.5" /> Supabase required for live data
                </span>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
                {MERCHANT_NAV.slice(0, 8).map((mod) => {
                  const Icon = mod.icon;
                  const active = merchantSection === mod.id;
                  return (
                    <button
                      key={mod.id}
                      type="button"
                      onClick={() => setMerchantSection(mod.id)}
                      className={`rounded-2xl border p-5 text-left transition-colors ${
                        active
                          ? 'border-[#13382C] bg-[#13382C] text-white'
                          : 'border-slate-200 bg-white text-[#10241D] hover:border-[#13382C]/40'
                      }`}
                    >
                      <Icon className={`h-5 w-5 ${active ? 'text-white' : 'text-[#13382C]'}`} />
                      <p className="mt-3 text-sm font-semibold">{mod.label}</p>
                      <p className={`mt-1 text-xs ${active ? 'text-white/75' : 'text-slate-500'}`}>
                        {mod.status}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="rounded-2xl border border-dashed border-[#13382C]/30 bg-white p-8 text-center">
                <Lock className="mx-auto h-7 w-7 text-[#13382C]" />
                <p className="mt-3 text-sm font-semibold text-[#10241D]">
                  No fake records or simulated sales metrics
                </p>
                <p className="mx-auto mt-1.5 max-w-lg text-xs leading-relaxed text-slate-600">
                  Real authentication, tenant switching, products, variants, digital asset storage,
                  and atomic inventory adjustments run inside <code className="font-mono">/storepilot/</code>{' '}
                  once connected to your Supabase project and deployed on Vercel.
                </p>
              </div>
            </div>
          ) : (
            <div className="space-y-6">
              <section className="rounded-2xl bg-[#13382C] p-8 text-white">
                <p className="text-xs font-semibold uppercase tracking-widest text-white/70">
                  StorePilot by Benny Digital Access
                </p>
                <h2 className="mt-2 text-3xl font-semibold tracking-tight">
                  Everything your business needs to sell online.
                </h2>
                <p className="mt-3 max-w-2xl text-sm text-white/80">
                  Production Next.js 15 + Supabase + Vercel SaaS codebase lives inside{' '}
                  <code className="rounded bg-white/15 px-1.5 py-0.5 font-mono text-xs">
                    /storepilot/
                  </code>{' '}
                  with strict multi-tenant Row Level Security and mobile web-app bottom navigation.
                </p>
              </section>

              <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
                {PHASES.map((item) => (
                  <div key={item.phase} className="rounded-2xl border border-slate-200 bg-white p-5">
                    <div className="flex items-center justify-between">
                      <span className="font-mono text-xs font-semibold text-slate-500">
                        {item.phase}
                      </span>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-[11px] font-medium ${
                          item.status === 'Committed'
                            ? 'bg-[#E3EFE8] text-[#13382C]'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        {item.status}
                      </span>
                    </div>
                    <h3 className="mt-2 text-base font-semibold text-[#10241D]">{item.title}</h3>
                    <p className="mt-2 text-xs leading-relaxed text-slate-600">{item.summary}</p>
                  </div>
                ))}
              </div>

              <section className="rounded-2xl border border-slate-200 bg-white p-6">
                <h3 className="text-sm font-semibold text-[#10241D]">
                  Migrations ({MIGRATIONS.length}) in /storepilot/supabase/migrations/
                </h3>
                <ol className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {MIGRATIONS.map((m, i) => (
                    <li
                      key={m}
                      className="rounded-xl border border-slate-200 bg-[#F6F8F6] px-3 py-2 font-mono text-xs text-slate-700"
                    >
                      {i + 1}. {m}
                    </li>
                  ))}
                </ol>
              </section>
            </div>
          )}
        </main>
      </div>

      {/* Real Mobile Web-App Bottom Footer Navigation Bar (matches reference) */}
      <nav
        aria-label="Mobile web-app footer navigation"
        className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-4 border-t border-white/10 bg-[#13382C] px-2 py-2 text-white lg:hidden"
      >
        {[
          { label: 'Store', icon: Home, active: tab === 'storefront', onClick: () => setTab('storefront') },
          { label: 'Merchant', icon: Grid2x2, active: tab === 'merchant', onClick: () => setTab('merchant') },
          { label: 'Status', icon: HelpCircle, active: tab === 'status', onClick: () => setTab('status') },
          { label: 'Menu', icon: Menu, active: mobileMenuOpen, onClick: () => setMobileMenuOpen(true) },
        ].map((item) => {
          const Icon = item.icon;
          return (
            <button
              key={item.label}
              type="button"
              onClick={item.onClick}
              className={`flex flex-col items-center gap-0.5 rounded-xl py-1 text-[10px] font-medium ${
                item.active ? 'bg-white/15 text-white' : 'text-white/75'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
