'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

const badgesScript = fs.readFileSync(path.join(__dirname, '..', 'badges', 'badges.js'), 'utf8');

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
                        checked: false,
                        hidden: false,
                        listeners: {},
                        textContent: '',
                        addEventListener(event, listener) {
                            this.listeners[event] = listener;
                        }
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
        JSON.parse(JSON.stringify(context.calculateBikeEstimate(2.5, []))),
        { amount: 12.5, oneSidedDateCount: 0 }
    );
});

test('one-sided warnings count dates independently of the aggregate counter', () => {
    const { context } = createRuntime();
    const result = JSON.parse(JSON.stringify(context.calculateBikeEstimate(2, [
        '2026-12-01_AM',
        '2026-12-01_PM',
        '2026-12-02_AM',
        '2026-12-03_PM'
    ])));

    assert.deepEqual(result, { amount: 10, oneSidedDateCount: 2 });
});

test('estimate and warning stay hidden until opted in', () => {
    const { context, elements } = createRuntime();

    context.renderBikeEstimate(1, ['2026-12-01_AM'], false);

    assert.equal(elements.get('bikeEstimate').hidden, true);
    assert.equal(elements.get('bikeEstimateWarning').hidden, true);

    context.renderBikeEstimate(1, ['2026-12-01_AM'], true);

    assert.equal(elements.get('bikeEstimate').hidden, false);
    assert.match(elements.get('bikeEstimateAmount').textContent, /€/);
    assert.equal(elements.get('bikeEstimateWarning').hidden, false);
    assert.match(elements.get('bikeEstimateWarning').textContent, /2,50 €/);
});

test('the estimate preference is stored in sync and does not change the counter', () => {
    const { context, elements, storage } = createRuntime({
        bicycleCount: 2,
        creditedGreenDates: ['2026-12-01_AM', '2026-12-01_PM']
    });

    context.refreshBikeEstimateDisplay(2);
    assert.equal(elements.get('bikeEstimate').hidden, true);

    context.setupBikeEstimateToggle();
    const toggle = elements.get('showBikeEstimate');
    assert.equal(toggle.checked, false);

    toggle.checked = true;
    toggle.listeners.change();

    assert.equal(storage.showBikeEstimate, true);
    assert.equal(elements.get('bikeEstimate').hidden, false);
    assert.equal(storage.bicycleCount, 2);
});
