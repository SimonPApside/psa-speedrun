'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const badgesScript = fs.readFileSync(path.join(__dirname, '..', 'badges', 'badges.js'), 'utf8');
const badgesHtml = fs.readFileSync(path.join(__dirname, '..', 'badges', 'badges.html'), 'utf8');
const badgesCss = fs.readFileSync(path.join(__dirname, '..', 'badges', 'badges.css'), 'utf8');
const popupHtml = fs.readFileSync(path.join(__dirname, '..', 'popup.html'), 'utf8');

function createRuntime(initialStorage = {}) {
    const elements = new Map();
    const storage = { ...initialStorage };
    const context = {
        chrome: {
            storage: {
                sync: {
                    get(defaults, callback) {
                        callback({ ...defaults, ...storage });
                    },
                    set(values, callback) {
                        Object.assign(storage, values);
                        callback?.();
                    }
                }
            }
        },
        document: {
            getElementById(id) {
                if (!elements.has(id)) {
                    elements.set(id, {
                        hidden: false,
                        textContent: '',
                    });
                }
                return elements.get(id);
            }
        }
    };

    vm.runInNewContext(badgesScript, context);
    return { context, elements, storage };
}

test('bike estimate applies five euros per saved bike workday', () => {
    const { context } = createRuntime();

    assert.deepEqual(
        context.calculateBikeEstimate(2.5),
        12.5
    );
});

test('estimate is rendered beside the counter without changing its saved count', () => {
    const { context, elements, storage } = createRuntime({ bicycleCount: 2 });

    context.refreshBikeEstimateDisplay(2);
    assert.equal(elements.get('bikeEstimateAmount').textContent, '10,00 €');
    assert.equal(storage.bicycleCount, 2);
    assert.match(badgesHtml, /id="bikeCount"[\s\S]*?id="bikeEstimateAmount"/);
    assert.doesNotMatch(badgesHtml, /id="bikeEstimate"[^>]*hidden/);
    assert.doesNotMatch(popupHtml, /Afficher l’estimation vélo/);
});

test('estimate amount remains selectable and has a contrasting selection style', () => {
    assert.match(badgesCss, /\.activity-badge__estimate strong\s*\{[^}]*color:\s*transparent/);
    assert.match(badgesCss, /\.activity-badge__estimate strong\s*\{[^}]*user-select:\s*text/);
    assert.match(badgesCss, /\.activity-badge__estimate strong::selection\s*\{[^}]*color:\s*#fff[^}]*background:\s*#166534/);
    assert.doesNotMatch(badgesCss, /\.activity-badge__estimate strong\s*\{[^}]*user-select:\s*none/);
});
