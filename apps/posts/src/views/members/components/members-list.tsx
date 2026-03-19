import MembersListItem from './members-list-item';
import {Member} from '@tryghost/admin-x-framework/api/members';
import {forwardRef, useRef} from 'react';
import {useInfiniteVirtualScroll} from '@components/virtual-table/use-infinite-virtual-scroll';
import {useScrollRestoration} from '@components/virtual-table/use-scroll-restoration';
import type {ActiveColumn} from '../member-query-params';

const HEADER_CELL = 'px-4 py-3 text-left text-xs font-medium uppercase tracking-wide text-gray-700';

const SpacerRow = ({height, colSpan}: { height: number; colSpan: number }) => (
    <tr aria-hidden="true" style={{height}}>
        <td colSpan={colSpan} />
    </tr>
);

const PlaceholderRow = forwardRef<HTMLTableRowElement, {colSpan: number}>(
    function PlaceholderRow({colSpan, ...props}, ref) {
        return (
            <tr
                ref={ref}
                {...props}
                aria-hidden="true"
            >
                <td className="h-[72px] px-4 py-3" colSpan={colSpan}>
                    <div
                        className="h-full animate-pulse rounded-md bg-muted"
                        data-testid="loading-placeholder"
                    />
                </td>
            </tr>
        );
    }
);

interface MembersListProps {
    items: Member[];
    totalItems: number;
    hasNextPage?: boolean;
    isFetchingNextPage?: boolean;
    fetchNextPage: () => void;
    isLoading?: boolean;
    showEmailOpenRate?: boolean;
    activeColumns: ActiveColumn[];
    timezone: string;
    onRowClick?: (memberId: string) => void;
}

function MembersList({
    items,
    totalItems,
    hasNextPage,
    isFetchingNextPage,
    fetchNextPage,
    isLoading,
    showEmailOpenRate = true,
    activeColumns,
    timezone,
    onRowClick
}: MembersListProps) {
    const parentRef = useRef<HTMLDivElement>(null);

    useScrollRestoration({parentRef, isLoading});

    const {visibleItems, spaceBefore, spaceAfter} = useInfiniteVirtualScroll({
        items,
        totalItems,
        hasNextPage,
        isFetchingNextPage,
        fetchNextPage,
        parentRef,
        estimateSize: () => 72 // Approximate row height
    });

    const handleRowClick = (memberId: string) => {
        if (onRowClick) {
            onRowClick(memberId);
        } else {
            // Default: Navigate to Ember member detail page
            window.location.hash = `/members/${memberId}`;
        }
    };

    const baseColCount = 4 + (showEmailOpenRate ? 1 : 0);
    const totalColCount = baseColCount + activeColumns.length;

    return (
        <div ref={parentRef} className="overflow-x-auto">
            <table
                className="w-full border-collapse lg:table-fixed"
                data-testid="members-list"
            >
                <colgroup className="hidden lg:table-column-group">
                    <col className="w-[30%] min-w-[360px]" />
                    <col className="w-[90px]" />
                    {showEmailOpenRate && <col className="w-[90px]" />}
                    <col className="w-[150px]" />
                    <col className="w-[120px]" />
                    {activeColumns.map(col => (
                        <col key={col.key} className="w-[250px]" />
                    ))}
                </colgroup>
                <thead className="sticky top-0 z-10 hidden border-b bg-background lg:table-header-group">
                    <tr>
                        <th className={HEADER_CELL}>
                            Member
                        </th>
                        <th className={HEADER_CELL}>
                            Status
                        </th>
                        {showEmailOpenRate && (
                            <th className={HEADER_CELL}>
                                Open rate
                            </th>
                        )}
                        <th className={HEADER_CELL}>
                            Location
                        </th>
                        <th className={HEADER_CELL}>
                            Created
                        </th>
                        {activeColumns.map(col => (
                            <th key={col.key} className={HEADER_CELL}>
                                {col.label}
                            </th>
                        ))}
                    </tr>
                </thead>
                <tbody>
                    <SpacerRow colSpan={totalColCount} height={spaceBefore} />
                    {visibleItems.map(({key, virtualItem, item, props}) => {
                        const shouldRenderPlaceholder =
                            virtualItem.index > items.length - 1;

                        if (shouldRenderPlaceholder) {
                            return <PlaceholderRow key={key} {...props} colSpan={totalColCount} />;
                        }

                        return (
                            <MembersListItem
                                key={key}
                                {...props}
                                activeColumns={activeColumns}
                                item={item}
                                showEmailOpenRate={showEmailOpenRate}
                                timezone={timezone}
                                onClick={handleRowClick}
                            />
                        );
                    })}
                    <SpacerRow colSpan={totalColCount} height={spaceAfter} />
                </tbody>
            </table>
        </div>
    );
}

export default MembersList;
