import { FlexWidget, TextWidget } from 'react-native-android-widget';
import { breakDown, rankNow, ymd, type Item } from '@orbit/core';
import { completeItem, snooze } from '@/lib/actions';
import { loadStore, store } from '@/lib/store';
import type { WidgetTaskHandlerProps } from 'react-native-android-widget';

export const WIDGET = 'JustThis';

const INK = '#f5f5f0', MUTE = '#8c8c88', MINT = '#5ef2b5', MINT_INK = '#04140d', BG = '#0b0b0b';

/** The one task the Today screen would show, plus how many things are done today. */
function data() {
  const s = store.getSnapshot();
  const today = ymd();
  const day = store.today(today);
  const card = rankNow(s, today, day.energy ?? 'med', day.wins).find(c => c.kind === 'item');
  const done = s.items.filter(i => i.doneAt && ymd(new Date(i.doneAt)) === today).length;
  return { item: card?.kind === 'item' ? card.item : undefined, done };
}

export function JustThisWidget({ item, done }: { item?: Item; done: number }) {
  return (
    <FlexWidget clickAction="OPEN_APP"
      style={{ height: 'match_parent', width: 'match_parent', backgroundColor: BG, borderRadius: 22, padding: 16, flexDirection: 'column', justifyContent: 'space-between' }}>
      <FlexWidget style={{ flexDirection: 'row', justifyContent: 'space-between', width: 'match_parent' }}>
        <TextWidget text={item ? 'JUST THIS' : 'WAYPOINT'} style={{ fontSize: 11, fontWeight: '800', color: MINT }} />
        <TextWidget text={`${done} done today`} style={{ fontSize: 11, fontWeight: '700', color: MUTE }} />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'column', width: 'match_parent' }}>
        <TextWidget text={item ? item.title : "That's everything."} maxLines={2} truncate="END" style={{ fontSize: 20, fontWeight: '700', color: INK }} />
        <TextWidget text={item ? `Tiny start: ${breakDown(item.title)[0]}` : 'Rest counts too.'} maxLines={1} truncate="END" style={{ fontSize: 12, color: MUTE, marginTop: 4 }} />
      </FlexWidget>
      <FlexWidget style={{ flexDirection: 'row', width: 'match_parent' }}>
        {item ? (
          <>
            <FlexWidget clickAction="DONE" clickActionData={{ id: item.id }}
              style={{ flex: 1, height: 44, backgroundColor: MINT, borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 8 }}>
              <TextWidget text="Done" style={{ fontSize: 14, fontWeight: '800', color: MINT_INK }} />
            </FlexWidget>
            <FlexWidget clickAction="LATER" clickActionData={{ id: item.id }}
              style={{ flex: 1, height: 44, backgroundColor: '#151515', borderRadius: 12, justifyContent: 'center', alignItems: 'center', marginRight: 8 }}>
              <TextWidget text="Not now" style={{ fontSize: 14, fontWeight: '700', color: INK }} />
            </FlexWidget>
          </>
        ) : <FlexWidget style={{ flex: 1 }} />}
        <FlexWidget clickAction="OPEN_URI" clickActionData={{ uri: 'waypoint://capture' }}
          style={{ width: 44, height: 44, backgroundColor: '#151515', borderRadius: 12, justifyContent: 'center', alignItems: 'center' }}>
          <TextWidget text="+" style={{ fontSize: 20, fontWeight: '800', color: MINT }} />
        </FlexWidget>
      </FlexWidget>
    </FlexWidget>
  );
}

export async function widgetTaskHandler({ widgetAction, clickAction, clickActionData, renderWidget }: WidgetTaskHandlerProps) {
  if (widgetAction === 'WIDGET_DELETED') return;
  await loadStore();
  if (widgetAction === 'WIDGET_CLICK' && (clickAction === 'DONE' || clickAction === 'LATER')) {
    const id = typeof clickActionData?.id === 'string' ? clickActionData.id : '';
    const it = store.get<Item>(id);
    // the tap may be stale: only act on a task that is still open
    if (it?.type === 'item' && it.kind === 'task' && !it.doneAt && !it.deleted) {
      if (clickAction === 'DONE') completeItem(id);
      else snooze(id);
      await store.flush();
    }
  }
  renderWidget(<JustThisWidget {...data()} />);
}

/** Called from the app whenever data changes, so the widget never shows a finished task. */
export const widgetProps = data;
