import { AssetFailure, assetFailureLine } from './asset-failure.js';
import { activeTranslator } from './messages/locale.js';

const { t } = activeTranslator();

describe('assetFailureLine', () => {
  it('names the asset and the status a server answered instead of its bytes', () => {
    const line = assetFailureLine(
      t,
      AssetFailure.Answered({
        url: '/assets/saerskriven_resvg.wasm',
        status: 404,
      }),
    );

    expect(line).toBe(
      t('reports.asset-answered', {
        url: '/assets/saerskriven_resvg.wasm',
        status: '404',
      }),
    );
    expect(line).toContain('/assets/saerskriven_resvg.wasm');
    expect(line).toContain('404');
  });

  it("keeps the browser's own text where the fetch was refused", () => {
    expect(
      assetFailureLine(t, AssetFailure.Unavailable({ reason: 'offline' })),
    ).toBe('offline');
  });

  it('names the face a build lacks', () => {
    expect(
      assetFailureLine(
        t,
        AssetFailure.FaceMissing({ face: 'LiberationSans-Regular.ttf' }),
      ),
    ).toContain('LiberationSans-Regular.ttf');
  });
});
