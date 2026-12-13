import { useEffect } from 'react';
import { requestWidgetUpdate } from 'react-native-android-widget';
import { store } from '@/lib/store';
import { JustThisWidget, WIDGET, widgetProps } from './JustThis';

/** Redraw the home-screen widget shortly after data changes, so it never shows a finished task. */
export function useWidgetRefresh() {
  useEffect(() => {
    let t: ReturnType<typeof setTimeout> | undefined;
    const unsub = store.subscribe(() => {
      clearTimeout(t);
      t = setTimeout(() => void requestWidgetUpdate({ widgetName: WIDGET, renderWidget: () => <JustThisWidget {...widgetProps()} /> }).catch(() => {}), 800);
    });
    return () => { clearTimeout(t); unsub(); };
  }, []);
}
