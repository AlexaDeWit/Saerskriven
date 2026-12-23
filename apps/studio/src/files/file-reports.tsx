import { Fragment } from 'react';
import { formatNames } from '../format-names.js';
import type { LossGroup } from '../messages/divergence/text.js';
import { useTranslator } from '../messages/locale.js';
import { useModelStore } from '../store/store.js';
import { DetailLines } from '../ui/detail-lines.js';
import { FailureNotice } from '../ui/failure-notice.js';
import { LiveRegion } from '../ui/live-region.js';
import { notKeptIn } from './capabilities.js';
import { describeExportNotice } from './export-notice.js';
import type { FileSession } from './file-commands.js';
import styles from './menu.module.css';
import { ConvertButton } from './not-kept.js';
import { formatOf, reportSections } from './session.js';

/**
 * The failure notice, the offer to convert a file whose format leaves
 * something off, the report of the last file crossing and the export report,
 * which hang under the chrome card. The offer names what the studio leaves
 * off and stays until it is dismissed or taken, drawing nothing once the open
 * file's format leaves nothing it names off. Each is empty until something is
 * refused, costs the model a key, opens as a new model, or is exported, and
 * each is worded on render, so a change of language rewords a standing
 * report. The crossing report draws one heading for each
 * part of it that has a line, and folds the lines of one kind under their
 * count. A report that replaces another is drawn as new
 * nodes above the same Dismiss button, so the live region says its notice and
 * headings although the last report had the same ones, and focus on the
 * button holds.
 */
export function FileReports({ session }: { readonly session: FileSession }) {
  const { t } = useTranslator();
  const failure = useModelStore((state) => state.lastFailure);
  const file = useModelStore((state) => state.file);
  const {
    dismissConvert,
    dismissExportNotice,
    dismissReport,
    exportNotice,
    offersConvert,
    report,
    reportSequence,
  } = session;
  const exported =
    exportNotice === undefined
      ? undefined
      : describeExportNotice(t, exportNotice);
  const offered = offersConvert
    ? [...notKeptIn(file)].filter((feature) => feature !== 'diagrams')
    : [];

  return (
    <>
      <FailureNotice failure={failure} />
      <LiveRegion
        className={styles.report}
        label={t('reports.convert-region')}
        testId="convert-offer"
      >
        {offered.length > 0 && (
          <>
            <p className={styles.headline}>
              {t('reports.convert-offer', {
                format: formatNames[formatOf(file)],
                features: offered.map((feature) =>
                  t(`enums.feature-${feature}`),
                ),
              })}
            </p>
            <p className={styles.notice}>{t('reports.convert-offer-save')}</p>
            <div className={styles.actions}>
              <ConvertButton className={styles.dismiss} />
              <Dismiss
                label={t('reports.dismiss-convert')}
                onClick={dismissConvert}
              />
            </div>
          </>
        )}
      </LiveRegion>
      <LiveRegion
        className={styles.report}
        label={t('reports.region')}
        testId="loss-report"
      >
        {report !== undefined && (
          <>
            <Fragment key={reportSequence}>
              {report.readOnlyFormat !== undefined && (
                <p className={styles.notice}>
                  {t('reports.opened-read-only', {
                    format: formatNames[report.readOnlyFormat],
                  })}
                </p>
              )}
              {reportSections(t, report).map(({ heading, groups }) => (
                <Fragment key={heading}>
                  <p className={styles.headline}>{t(heading)}</p>
                  <ul className={styles.lines}>
                    {groups.map(({ summary, lines }, index) => (
                      <LossEntry
                        key={`${String(index)} ${summary ?? lines[0]}`}
                        lines={lines}
                        summary={summary}
                      />
                    ))}
                  </ul>
                </Fragment>
              ))}
            </Fragment>
            <Dismiss
              label={t('reports.dismiss-report')}
              onClick={dismissReport}
            />
          </>
        )}
        {exported !== undefined && (
          <div data-testid="export-report">
            <p className={styles.headline}>{exported.headline}</p>
            {exported.details.length > 0 && (
              <DetailLines className={styles.lines} lines={exported.details} />
            )}
            <Dismiss
              label={t('reports.dismiss-export')}
              onClick={dismissExportNotice}
            />
          </div>
        )}
      </LiveRegion>
    </>
  );
}

function LossEntry({ summary, lines }: LossGroup) {
  return summary === undefined ? (
    <li>{lines[0]}</li>
  ) : (
    <li className={styles.folded}>
      <DetailLines className={styles.lines} lines={lines} summary={summary} />
    </li>
  );
}

function Dismiss({
  label,
  onClick,
}: {
  readonly label: string;
  readonly onClick: () => void;
}) {
  return (
    <button className={styles.dismiss} onClick={onClick} type="button">
      {label}
    </button>
  );
}
