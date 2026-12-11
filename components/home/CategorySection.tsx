import type { HomepageCategory } from '@/lib/homepage-catalog';
import CategoryHeader from '@/components/home/CategoryHeader';
import CategoryTile from '@/components/home/CategoryTile';

interface CategorySectionProps {
  category: HomepageCategory;
}

/**
 * CategorySection — the homepage's unified service grid.
 * Renders a refined centered category header, a clean responsive grid of equal
 * CategoryTiles (photo + name, nothing else).
 */
export default function CategorySection({ category }: CategorySectionProps) {
  const dark = category.tone === 'dark';
  const emergency = category.id === 'emergency';
  const total = category.items.length;
  const bgClass =
    category.tone === 'mist'
      ? 'border-b border-brand-100/70 bg-mist-50'
      : category.tone === 'dark'
        ? 'bg-brand-600'
        : 'border-b border-brand-100/70 bg-white';

  const phoneColumns = category.id === 'services' ? 4 : 3;
  const centreLastOnPhone = total % phoneColumns === 1;
  const compact = emergency || category.id === 'services';

  return (
    <section className={bgClass} aria-label={category.title}>
      <div
        className={`mx-auto w-full max-w-7xl px-4 sm:px-6 lg:px-8 ${
          emergency ? 'py-2.5 sm:py-3 lg:py-3.5' : 'py-4 sm:py-5 lg:py-6'
        }`}
      >
        <CategoryHeader
          title={category.title}
          description={emergency ? undefined : category.description}
          dark={dark}
          compact={compact}
          hideDescriptionOnMobile={category.id === 'daily' || category.id === 'shop-travel'}
        />

        {/* Four compact service tiles per row on phones; keep every service
            reachable without horizontal scrolling. */}
        <div
          className={`grid ${
            emergency ? 'mt-2 gap-x-1 gap-y-1.5 sm:mt-2.5 sm:gap-x-1.5 sm:gap-y-2 lg:gap-x-2 lg:gap-y-2 lg:mx-auto lg:w-full lg:max-w-[44rem]' : category.id === 'services' ? 'mt-3 gap-x-1 gap-y-2 sm:mt-4 sm:gap-x-2.5 sm:gap-y-3 lg:gap-x-3 lg:gap-y-4' : 'mt-3 gap-x-2 gap-y-2.5 sm:mt-4 sm:gap-x-2.5 sm:gap-y-3 lg:gap-x-3 lg:gap-y-4'
          } ${
            category.grid ?? 'grid-cols-4 sm:grid-cols-4 lg:grid-cols-7'
          }`}
        >
          {category.items.map((item, index) => (
            <div
              key={item.id}
              className={`${item.layoutClass ?? ''}${centreLastOnPhone && index === total - 1 ? ' max-sm:col-start-2' : ''}`}
            >
              <CategoryTile item={item} compact={compact} />
            </div>
          ))}
        </div>

      </div>
    </section>
  );
}