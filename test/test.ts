/* eslint-disable @typescript-eslint/no-empty-function, @typescript-eslint/no-unsafe-call, @typescript-eslint/no-unsafe-member-access, @typescript-eslint/no-unsafe-argument, @typescript-eslint/no-floating-promises -- Test fixtures include empty functions, untyped values, and promises. */
/* eslint-disable node-test/no-conditional-assertion -- Each loop checks a fixed set of fixtures. */
import {Buffer} from 'node:buffer';
import fs from 'node:fs';
import net from 'node:net';
import Stream from 'node:stream';
import {inspect} from 'node:util';
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {Subject, Observable} from 'rxjs';
import {temporaryFile} from 'tempy';
import {expectTypeOf} from 'nz';
import ZenObservable from 'zen-observable';
import is, {
	assert as isAssert,
	assertArray,
	assertPropertyKey,
	detect,
	type AssertionTypeDescription,
	type NaN as NaNType,
	type Predicate,
	type Primitive,
	type TypedArray,
	type TypeName,
	type UrlString,
	type Whitespace,
} from '../source/index.ts';
import {keysOf} from '../source/utilities.ts';

class PromiseSubclassFixture<T> extends Promise<T> {}
class ErrorSubclassFixture extends Error {}

const {window} = new JSDOM();
const {document} = window;

type Test = Readonly<{
	fixtures: unknown[];
	typename?: TypeName;
	typeDescription?: AssertionTypeDescription;
}>;

// Every entry should be unique and belongs in the most specific type for that entry
const reusableFixtures = {
	asyncFunction: [async function () {}, async () => {}],
	asyncGeneratorFunction: [
		async function * () {},
		async function * () {
			yield 4;
		},
	],
	boundFunction: [() => {}, function () {}.bind(null)], // eslint-disable-line no-extra-bind
	buffer: [Buffer.from('🦄')],
	emptyArray: [[], new Array()], // eslint-disable-line @typescript-eslint/no-array-constructor
	emptyMap: [new Map()],
	emptySet: [new Set()],
	emptyString: ['', String()],
	function: [
		function foo() {}, // eslint-disable-line func-names
		function () {},
	],
	generatorFunction: [
		function * () {},
		function * () {
			yield 4;
		},
	],
	infinite: [Infinity, -Infinity],
	integer: [0, -0, 6],
	nativePromise: [Promise.resolve(), PromiseSubclassFixture.resolve()],
	number: [1.4],
	numericString: ['5', '-3.2', 'Infinity', '0x56'],
	plainObject: [
		{x: 1},
		Object.create(null),
		new Object(), // eslint-disable-line no-object-constructor
		structuredClone({x: 1}),
		structuredClone(Object.create(null)),
		structuredClone(new Object()), // eslint-disable-line no-object-constructor
	],
	promise: [Object.create({then() {}, catch() {}})], // eslint-disable-line unicorn/no-thenable
	safeInteger: [(2 ** 53) - 1, -(2 ** 53) + 1],
} as const satisfies Partial<{[K in keyof typeof is]: unknown[]}>;

const primitiveTypes = {
	undefined: {
		fixtures: [
			undefined,
		],
		typename: 'undefined',
	},
	null: {
		fixtures: [
			null,
		],
		typename: 'null',
	},
	string: {
		fixtures: [
			'🦄',
			'hello world',
			...reusableFixtures.emptyString,
			...reusableFixtures.numericString,
		],
		typename: 'string',
	},
	emptyString: {
		fixtures: [...reusableFixtures.emptyString],
		typename: 'string',
		typeDescription: 'empty string',
	},
	number: {
		fixtures: [
			...reusableFixtures.number,
			...reusableFixtures.infinite,
			...reusableFixtures.integer,
			...reusableFixtures.safeInteger,
		],
		typename: 'number',
	},
	bigint: {
		fixtures: [
			1n,
			0n,
			-0n,
			1234n,
		],
		typename: 'bigint',
	},
	boolean: {
		fixtures: [
			true, false,
		],
		typename: 'boolean',
	},
	numericString: {
		fixtures: [...reusableFixtures.numericString],
		typename: 'string',
		typeDescription: 'string with a number',
	},
	nan: {
		fixtures: [
			NaN,
			Number.NaN, // eslint-disable-line unicorn/prefer-global-number-constants -- Test both forms.
		],
		typename: 'NaN',
		typeDescription: 'NaN',
	},
	nullOrUndefined: {
		fixtures: [
			null,
			undefined,
		],
		typeDescription: 'null or undefined',
	},
	integer: {
		fixtures: [...reusableFixtures.integer, ...reusableFixtures.safeInteger],
		typename: 'number',
		typeDescription: 'integer',
	},
	safeInteger: {
		fixtures: [...reusableFixtures.integer, ...reusableFixtures.safeInteger],
		typename: 'number',
		typeDescription: 'safe integer',
	},
	infinite: {
		fixtures: [...reusableFixtures.infinite],
		typename: 'number',
		typeDescription: 'infinite number',
	},
} as const satisfies Partial<{[K in keyof typeof is]: Test}>;

const objectTypes = {
	symbol: {
		fixtures: [
			Symbol('🦄'),
		],
		typename: 'symbol',
	},
	array: {
		fixtures: [
			[1, 2],
			Array.from({length: 2}),
			...reusableFixtures.emptyArray,
		],
		typename: 'Array',
	},
	emptyArray: {
		fixtures: [...reusableFixtures.emptyArray],
		typename: 'Array',
		typeDescription: 'empty array',
	},
	function: {
		fixtures: [
			...reusableFixtures.asyncFunction,
			...reusableFixtures.asyncGeneratorFunction,
			...reusableFixtures.boundFunction,
			...reusableFixtures.function,
			...reusableFixtures.generatorFunction,
		],
		typename: 'Function',
	},
	buffer: {
		fixtures: [...reusableFixtures.buffer],
		typename: 'Buffer',
	},
	blob: {
		fixtures: [
			new window.Blob(),
			new File([], 'unicorn.txt'),
			new window.File([], 'unicorn.txt'),
		],
		typename: 'Blob',
	},
	object: {
		fixtures: [
			Object.create({x: 1}),
			{[Symbol.toStringTag]: 'String'},
			...reusableFixtures.plainObject,
		],
		typename: 'Object',
	},
	regExp: {
		fixtures: [
			/\w/v,
			// eslint-disable-next-line prefer-regex-literals
			new RegExp(String.raw`\w`, 'v'),
		],
		typename: 'RegExp',
	},
	date: {
		fixtures: [
			new Date(),
		],
		typename: 'Date',
	},
	error: {
		fixtures: [
			new Error('🦄'),
			new ErrorSubclassFixture(),
			new DOMException('🦄'),
			new window.DOMException('🦄'),
		],
		typename: 'Error',
	},
	nativePromise: {
		fixtures: [...reusableFixtures.nativePromise],
		typename: 'Promise',
		typeDescription: 'native Promise',
	},
	promise: {
		fixtures: [
			...reusableFixtures.nativePromise,
			...reusableFixtures.promise,
		],
		typename: 'Promise',
		typeDescription: 'Promise',
	},
	generator: {
		fixtures: [
			(function * () {
				yield 4;
			})(),
		],
		typename: 'Generator',
	},
	asyncGenerator: {
		fixtures: [
			(async function * () {
				yield 4;
			})(),
		],
		typename: 'AsyncGenerator',
	},
	generatorFunction: {
		fixtures: [...reusableFixtures.generatorFunction],
		typename: 'Function',
		typeDescription: 'GeneratorFunction',
	},
	asyncGeneratorFunction: {
		fixtures: [...reusableFixtures.asyncGeneratorFunction],
		typename: 'Function',
		typeDescription: 'AsyncGeneratorFunction',
	},
	asyncFunction: {
		fixtures: [...reusableFixtures.asyncFunction],
		typename: 'Function',
		typeDescription: 'AsyncFunction',
	},
	boundFunction: {
		fixtures: [...reusableFixtures.boundFunction, ...reusableFixtures.asyncFunction],
		typename: 'Function',
		typeDescription: 'bound Function',
	},
	map: {
		fixtures: [
			new Map([['one', '1']]),
			...reusableFixtures.emptyMap,
		],
		typename: 'Map',
	},
	emptyMap: {
		fixtures: [...reusableFixtures.emptyMap],
		typename: 'Map',
		typeDescription: 'empty map',
	},
	set: {
		fixtures: [
			new Set(['one']),
			...reusableFixtures.emptySet,
		],
		typename: 'Set',
	},
	emptySet: {
		fixtures: [...reusableFixtures.emptySet],
		typename: 'Set',
		typeDescription: 'empty set',
	},
	weakSet: {
		fixtures: [
			new WeakSet(),
		],
		typename: 'WeakSet',
	},
	weakRef: {
		fixtures: [
			new window.WeakRef({}),
		],
		typename: 'WeakRef',
	},
	weakMap: {
		fixtures: [
			new WeakMap(),
		],
		typename: 'WeakMap',
	},
	int8Array: {
		fixtures: [
			new Int8Array(),
		],
		typename: 'Int8Array',
	},
	uint8Array: {
		fixtures: [
			new Uint8Array(),
		],
		typename: 'Uint8Array',
	},
	uint8ClampedArray: {
		fixtures: [
			new Uint8ClampedArray(),
		],
		typename: 'Uint8ClampedArray',
	},
	int16Array: {
		fixtures: [
			new Int16Array(),
		],
		typename: 'Int16Array',
	},
	uint16Array: {
		fixtures: [
			new Uint16Array(),
		],
		typename: 'Uint16Array',
	},
	int32Array: {
		fixtures: [
			new Int32Array(),
		],
		typename: 'Int32Array',
	},
	uint32Array: {
		fixtures: [
			new Uint32Array(),
		],
		typename: 'Uint32Array',
	},
	float32Array: {
		fixtures: [
			new Float32Array(),
		],
		typename: 'Float32Array',
	},
	float64Array: {
		fixtures: [
			new Float64Array(),
		],
		typename: 'Float64Array',
	},
	bigInt64Array: {
		fixtures: [
			new BigInt64Array(),
		],
		typename: 'BigInt64Array',
	},
	bigUint64Array: {
		fixtures: [
			new BigUint64Array(),
		],
		typename: 'BigUint64Array',
	},
	arrayBuffer: {
		fixtures: [
			new ArrayBuffer(10),
		],
		typename: 'ArrayBuffer',
	},
	dataView: {
		fixtures: [
			new DataView(new ArrayBuffer(10)),
		],
		typename: 'DataView',
	},
	plainObject: {
		fixtures: [
			...reusableFixtures.plainObject,
		],
		typename: 'Object',
		typeDescription: 'plain object',
	},
	htmlElement: {
		fixtures: [
			'div',
			'input',
			'span',
			'img',
			'canvas',
			'script',
		]
			.map(fixture => document.createElement(fixture)),
		typeDescription: 'HTMLElement',
	},
	observable: {
		fixtures: [
			new Observable(),
			new Subject(),
			new ZenObservable(() => {}),
		],
		typename: 'Observable',
	},
	nodeStream: {
		fixtures: [
			fs.createReadStream('readme.md'),
			fs.createWriteStream(temporaryFile()),
			new net.Socket(),
			new Stream.Duplex(),
			new Stream.PassThrough(),
			new Stream.Readable(),
			new Stream.Transform(),
			new Stream.Stream(),
			new Stream.Writable(),
		],
		typename: 'Object',
		typeDescription: 'Node.js Stream',
	},
	formData: {
		fixtures: [
			new window.FormData(),
		],
		typename: 'FormData',
	},
} as const satisfies Partial<{[K in keyof typeof is]: Test}>;

const types = {
	...objectTypes,
	...primitiveTypes,
} as const satisfies Partial<{[K in keyof typeof is]: Test}>;

type TypeNameWithFixture = keyof typeof types;

const subClasses = new Map<TypeNameWithFixture, TypeNameWithFixture[]>([
	['uint8Array', ['buffer']], // It's too hard to differentiate the two
	['object', keysOf(objectTypes)],
]);

const notAssertionFixtures = {
	bigint: {fixture: 1n, nonFixture: '🦄', typeDescription: 'bigint'},
	boolean: {fixture: false, nonFixture: '🦄', typeDescription: 'boolean'},
	null: {fixture: null, nonFixture: '🦄', typeDescription: 'null'},
	nullOrUndefined: {fixtures: [null, undefined], nonFixture: '🦄', typeDescription: 'null or undefined'},
	primitive: {fixtures: [false, null, undefined], nonFixture: [], typeDescription: 'primitive'},
	string: {fixture: '🦄', nonFixture: 1, typeDescription: 'string'},
	symbol: {fixture: Symbol('🦄'), nonFixture: '🦄', typeDescription: 'symbol'},
	undefined: {fixture: undefined, nonFixture: null, typeDescription: 'undefined'},
} as const satisfies Record<keyof typeof isAssert.not, ({fixture: unknown} | {fixtures: unknown[]}) & {nonFixture: unknown; typeDescription: string}>;

// This ensures a certain method matches only the types it's supposed to and none of the other methods' types
for (const type of keysOf(types)) {
	test(`is.${type}`, () => {
		const {fixtures, typeDescription, typename} = types[type] as Test;
		const valueType = typeDescription ?? typename ?? 'unspecified';

		const testAssert: (value: unknown) => never | void = isAssert[type];
		const testIs: Predicate = is[type];

		for (const fixture of fixtures) {
			assert.ok(testIs(fixture), `Value: ${inspect(fixture)}`);
			testAssert(fixture);

			if (typename !== undefined) {
				assert.strictEqual(is(fixture), typename);
			}
		}

		for (const key of keysOf(types)) {
			if (key === type || subClasses.get(type)?.includes(key)) {
				continue;
			}

			for (let i = 0; i < types[key].fixtures.length; i += 1) {
				const fixture: unknown = types[key].fixtures[i];

				if (fixtures.includes(fixture)) {
					continue; // eslint-disable-line unicorn/no-break-in-nested-loop -- Skip fixtures shared by both types.
				}

				assert.strictEqual(testIs(fixture), false, `${key}.fixture[${i}]: ${inspect(fixture)} should not be ${type}`);
				assert.throws(() => {
					testAssert(fixture);
				}, {
					message: `Expected value which is \`${valueType}\`, received value of type \`${is(fixture)}\`.`,
				});
			}
		}
	});
}

test('detect is also exported as a named export', () => {
	assert.strictEqual(detect, is.detect);
	assert.strictEqual(detect('🦄'), 'string');
});

test('is.positiveNumber', () => {
	assert.ok(is.positiveNumber(6));
	assert.ok(is.positiveNumber(1.4));
	assert.ok(is.positiveNumber(Infinity));

	isAssert.positiveNumber(6);
	isAssert.positiveNumber(1.4);
	isAssert.positiveNumber(Infinity);

	assert.strictEqual(is.positiveNumber(0), false);
	assert.strictEqual(is.positiveNumber(-0), false);
	assert.strictEqual(is.positiveNumber(-6), false);
	assert.strictEqual(is.positiveNumber(-1.4), false);
	assert.strictEqual(is.positiveNumber(-Infinity), false);
	assert.strictEqual(is.positiveNumber(NaN), false);

	assert.throws(() => {
		isAssert.positiveNumber(0);
	}, TypeError);
	assert.throws(() => {
		isAssert.positiveNumber(-0);
	}, TypeError);
	assert.throws(() => {
		isAssert.positiveNumber(-6);
	}, TypeError);
	assert.throws(() => {
		isAssert.positiveNumber(-1.4);
	}, TypeError);
	assert.throws(() => {
		isAssert.positiveNumber(-Infinity);
	}, TypeError);
});

test('is.nan', () => {
	assert.ok(is.nan(Number.NaN)); // eslint-disable-line unicorn/prefer-global-number-constants -- Test both forms.
	assert.ok(is.nan(NaN));

	isAssert.nan(NaN);

	assert.strictEqual(is.nan(0), false);
	assert.strictEqual(is.nan(-0), false);
	assert.strictEqual(is.nan(1), false);
	assert.strictEqual(is.nan(Infinity), false);
	assert.strictEqual(is.nan(-Infinity), false);
	assert.strictEqual(is.nan('NaN'), false);
	assert.strictEqual(is.nan(undefined), false);

	assert.throws(() => {
		isAssert.nan(0);
	}, TypeError);
	assert.throws(() => {
		isAssert.nan(1);
	}, TypeError);
	assert.throws(() => {
		isAssert.nan('NaN');
	}, TypeError);
});

test('is.finiteNumber', () => {
	assert.ok(is.finiteNumber(6));
	assert.ok(is.finiteNumber(-6));
	assert.ok(is.finiteNumber(0));
	assert.ok(is.finiteNumber(1.4));

	isAssert.finiteNumber(6);
	isAssert.finiteNumber(0);

	assert.strictEqual(is.finiteNumber(Infinity), false);
	assert.strictEqual(is.finiteNumber(-Infinity), false);
	assert.strictEqual(is.finiteNumber(NaN), false);

	assert.throws(() => {
		isAssert.finiteNumber(Infinity);
	}, TypeError);
	assert.throws(() => {
		isAssert.finiteNumber(-Infinity);
	}, TypeError);
	assert.throws(() => {
		isAssert.finiteNumber(NaN);
	}, TypeError);
});

test('is.negativeNumber', () => {
	assert.ok(is.negativeNumber(-6));
	assert.ok(is.negativeNumber(-1.4));
	assert.ok(is.negativeNumber(-Infinity));

	isAssert.negativeNumber(-6);
	isAssert.negativeNumber(-1.4);
	isAssert.negativeNumber(-Infinity);

	assert.strictEqual(is.negativeNumber(0), false);
	assert.strictEqual(is.negativeNumber(-0), false);
	assert.strictEqual(is.negativeNumber(6), false);
	assert.strictEqual(is.negativeNumber(1.4), false);
	assert.strictEqual(is.negativeNumber(Infinity), false);
	assert.strictEqual(is.negativeNumber(NaN), false);

	assert.throws(() => {
		isAssert.negativeNumber(0);
	}, TypeError);
	assert.throws(() => {
		isAssert.negativeNumber(-0);
	}, TypeError);
	assert.throws(() => {
		isAssert.negativeNumber(6);
	}, TypeError);
	assert.throws(() => {
		isAssert.negativeNumber(1.4);
	}, TypeError);
	assert.throws(() => {
		isAssert.negativeNumber(Infinity);
	}, TypeError);
});

test('is.nonNegativeNumber', () => {
	assert.ok(is.nonNegativeNumber(0));
	assert.ok(is.nonNegativeNumber(6));
	assert.ok(is.nonNegativeNumber(1.4));
	assert.ok(is.nonNegativeNumber(Infinity));

	isAssert.nonNegativeNumber(0);
	isAssert.nonNegativeNumber(6);

	assert.ok(is.nonNegativeNumber(-0)); // -0 >= 0 is true in JavaScript
	assert.strictEqual(is.nonNegativeNumber(-6), false);
	assert.strictEqual(is.nonNegativeNumber(-1.4), false);
	assert.strictEqual(is.nonNegativeNumber(-Infinity), false);
	assert.strictEqual(is.nonNegativeNumber(NaN), false);

	assert.throws(() => {
		isAssert.nonNegativeNumber(-6);
	}, TypeError);
	assert.throws(() => {
		isAssert.nonNegativeNumber(-Infinity);
	}, TypeError);
});

test('is.positiveInteger', () => {
	assert.ok(is.positiveInteger(1));
	assert.ok(is.positiveInteger(6));
	assert.ok(is.positiveInteger(100));

	isAssert.positiveInteger(1);
	isAssert.positiveInteger(6);

	assert.strictEqual(is.positiveInteger(0), false);
	assert.strictEqual(is.positiveInteger(-1), false);
	assert.strictEqual(is.positiveInteger(1.5), false);
	assert.strictEqual(is.positiveInteger(Infinity), false);
	assert.strictEqual(is.positiveInteger(NaN), false);

	assert.throws(() => {
		isAssert.positiveInteger(0);
	}, TypeError);
	assert.throws(() => {
		isAssert.positiveInteger(-1);
	}, TypeError);
	assert.throws(() => {
		isAssert.positiveInteger(1.5);
	}, TypeError);
});

test('is.negativeInteger', () => {
	assert.ok(is.negativeInteger(-1));
	assert.ok(is.negativeInteger(-6));
	assert.ok(is.negativeInteger(-100));

	isAssert.negativeInteger(-1);
	isAssert.negativeInteger(-6);

	assert.strictEqual(is.negativeInteger(0), false);
	assert.strictEqual(is.negativeInteger(-0), false); // -0 < 0 is false in JavaScript
	assert.strictEqual(is.negativeInteger(1), false);
	assert.strictEqual(is.negativeInteger(-1.5), false);
	assert.strictEqual(is.negativeInteger(-Infinity), false);
	assert.strictEqual(is.negativeInteger(NaN), false);

	assert.throws(() => {
		isAssert.negativeInteger(0);
	}, TypeError);
	assert.throws(() => {
		isAssert.negativeInteger(1);
	}, TypeError);
	assert.throws(() => {
		isAssert.negativeInteger(-1.5);
	}, TypeError);
	assert.throws(() => {
		isAssert.negativeInteger(-Infinity);
	}, TypeError);
});

test('is.nonNegativeInteger', () => {
	assert.ok(is.nonNegativeInteger(0));
	assert.ok(is.nonNegativeInteger(1));
	assert.ok(is.nonNegativeInteger(100));

	isAssert.nonNegativeInteger(0);
	isAssert.nonNegativeInteger(1);

	assert.ok(is.nonNegativeInteger(-0)); // -0 >= 0 is true in JavaScript

	assert.strictEqual(is.nonNegativeInteger(-1), false);
	assert.strictEqual(is.nonNegativeInteger(1.5), false);
	assert.strictEqual(is.nonNegativeInteger(Infinity), false);
	assert.strictEqual(is.nonNegativeInteger(NaN), false);

	assert.throws(() => {
		isAssert.nonNegativeInteger(-1);
	}, TypeError);
	assert.throws(() => {
		isAssert.nonNegativeInteger(1.5);
	}, TypeError);
	assert.throws(() => {
		isAssert.nonNegativeInteger(Infinity);
	}, TypeError);
});

test('is.infinite', () => {
	assert.ok(is.infinite(Infinity));
	assert.ok(is.infinite(-Infinity));

	isAssert.infinite(Infinity);
	isAssert.infinite(-Infinity);

	assert.strictEqual(is.infinite(0), false);
	assert.strictEqual(is.infinite(1), false);
	assert.strictEqual(is.infinite(-1), false);
	assert.strictEqual(is.infinite(NaN), false);
	assert.strictEqual(is.infinite(Number.MAX_VALUE), false);
	assert.strictEqual(is.infinite('Infinity'), false);

	assert.throws(() => {
		isAssert.infinite(0);
	}, TypeError);
	assert.throws(() => {
		isAssert.infinite(NaN);
	}, TypeError);
});

test('is.numericString supplemental', () => {
	assert.strictEqual(is.numericString(''), false);
	assert.strictEqual(is.numericString(' '), false);
	assert.strictEqual(is.numericString(' \t\t\n'), false);
	assert.strictEqual(is.numericString(1), false);
	assert.strictEqual(is.numericString(' 5'), false);
	assert.strictEqual(is.numericString('5 '), false);
	assert.strictEqual(is.numericString(' 5 '), false);
	assert.strictEqual(is.numericString('\t3'), false);
	assert.throws(() => {
		isAssert.numericString('');
	}, TypeError);
	assert.throws(() => {
		isAssert.numericString(1);
	}, TypeError);
});

test('is.array supplemental', () => {
	assert.ok(is.array([1, 2, 3], is.number));
	assert.strictEqual(is.array([1, '2', 3], is.number), false);

	isAssert.array([1, 2], isAssert.number);

	assert.throws(() => {
		isAssert.array([1, '2'], isAssert.number);
	}, TypeError);

	{
		const x: unknown[] = [1, 2, 3];
		isAssert.array(x, isAssert.number);
		x[0]?.toFixed(0);
	}

	{
		const x: unknown[] = [1, 2, 3];
		if (is.array<number>(x, is.number)) {
			x[0]?.toFixed(0);
		}
	}

	assert.throws(() => {
		isAssert.array([1, '2'], isAssert.number, 'Expected numbers');
	}, /Expected numbers/v);
});

test('assert.array with a nested `assert.array` and a message', () => {
	isAssert.array([[1], []], isAssert.array, 'Expected arrays');

	assert.throws(() => {
		isAssert.array([[1], 2], isAssert.array, 'Expected arrays');
	}, {name: 'TypeError', message: 'Expected arrays'});

	assert.throws(() => {
		assertArray([1], assertArray, 'Expected arrays');
	}, {name: 'TypeError', message: 'Expected arrays'});
});

test('assertions that take an assertion need an assertion function', () => {
	// A type guard returns a boolean instead of throwing, so passing one does nothing. Documented in the readme.
	isAssert.array([1, '🦄'], is.number); // eslint-disable-line @typescript-eslint/strict-void-return

	isAssert.optional('🦄', is.number); // eslint-disable-line @typescript-eslint/strict-void-return

	assert.throws(() => {
		isAssert.array([1, '🦄'], isAssert.number);
	}, {
		name: 'TypeError',
		message: 'Expected value which is `number`, received value of type `string`.',
	});

	assert.throws(() => {
		isAssert.optional(1, isAssert.string);
	}, {
		name: 'TypeError',
		message: 'Expected value which is `string`, received value of type `number`.',
	});
});

test('is.arrayOf', () => {
	const isStringArray = is.arrayOf(is.string);
	assert.ok(isStringArray(['a', 'b', 'c']));
	assert.ok(isStringArray([]));
	assert.strictEqual(isStringArray([1, 2, 3]), false);
	assert.strictEqual(isStringArray(['a', 1]), false);
	assert.strictEqual(isStringArray('not an array'), false);
	assert.strictEqual(isStringArray(undefined), false);

	const isNumberArray = is.arrayOf(is.number);
	assert.ok(isNumberArray([1, 2, 3]));
	assert.strictEqual(isNumberArray([1, '2']), false);
});

test('is.oneOf', () => {
	const isDirection = is.oneOf(['north', 'south', 'east', 'west'] as const);
	assert.ok(isDirection('north'));
	assert.ok(isDirection('west'));
	assert.strictEqual(isDirection('up'), false);
	assert.strictEqual(isDirection(1), false);
	assert.strictEqual(isDirection(undefined), false);

	const isSmallNumber = is.oneOf([1, 2, 3] as const);
	assert.ok(isSmallNumber(1));
	assert.strictEqual(isSmallNumber(4), false);

	// Empty values array always returns false
	const isNever = is.oneOf([] as const);
	assert.strictEqual(isNever('anything'), false);

	// Array.includes uses SameValueZero, so NaN matches NaN (unlike ===)
	const isNanValue = is.oneOf([NaN] as const);
	assert.ok(isNanValue(NaN));
});

test('is.boundFunction supplemental', () => {
	assert.strictEqual(is.boundFunction(function () {}), false); // eslint-disable-line prefer-arrow-callback

	assert.throws(() => {
		isAssert.boundFunction(function () {}); // eslint-disable-line prefer-arrow-callback
	}, TypeError);
});

test('is.asyncFunction supplemental', () => {
	const fixture = async () => {};
	assert.ok(is.asyncFunction(fixture));
	assert.ok(is.function(fixture().then));
	isAssert.function(fixture().then);
});

test('is.asyncGenerator supplemental', () => {
	const fixture = (async function * () {
		yield 4;
	})();
	assert.ok(is.asyncGenerator(fixture));
	assert.ok(is.function(fixture.next));
});

test('is.asyncGeneratorFunction supplemental', () => {
	const fixture = async function * () {
		yield 4;
	};

	assert.ok(is.asyncGeneratorFunction(fixture));
	assert.ok(is.function(fixture().next));
});

test('is.enumCase', () => {
	/* eslint-disable @typescript-eslint/naming-convention -- The fixtures below mirror the runtime shape of TypeScript enums, including their PascalCase member names. */
	// TypeScript `enum` syntax compiles to plain objects, which is all `is.enumCase` ever inspects. Plain objects are used so the test file stays within Node's erasable TypeScript syntax.
	const NonNumericalEnum = {
		Key1: 'key1',
		Key2: 'key2',
	} as const;

	const NumericKeyStringEnum = {
		0: 'zero',
		'01': 'padded',
	} as const;

	assert.ok(is.enumCase('key1', NonNumericalEnum));
	isAssert.enumCase('key1', NonNumericalEnum);

	assert.strictEqual(is.enumCase('invalid', NonNumericalEnum), false);
	assert.throws(() => {
		isAssert.enumCase('invalid', NonNumericalEnum);
	}, TypeError);

	assert.ok(is.enumCase('zero', NumericKeyStringEnum));
	assert.ok(is.enumCase('padded', NumericKeyStringEnum));
	isAssert.enumCase('zero', NumericKeyStringEnum);
	isAssert.enumCase('padded', NumericKeyStringEnum);

	// A numeric TypeScript enum has reverse mappings at runtime (`{Key1: 0, Key2: 1, 0: 'Key1', 1: 'Key2'}`), which must not count as enum cases.
	const NumericalEnum = {
		Key1: 0,
		Key2: 1,
		0: 'Key1',
		1: 'Key2',
	} as const;

	assert.ok(is.enumCase(0, NumericalEnum));
	assert.ok(is.enumCase(1, NumericalEnum));
	assert.strictEqual(is.enumCase('Key1', NumericalEnum), false);
	assert.strictEqual(is.enumCase('Key2', NumericalEnum), false);
	isAssert.enumCase(0, NumericalEnum);
	assert.throws(() => {
		isAssert.enumCase('Key1', NumericalEnum);
	}, TypeError);

	const HeterogeneousEnum = {
		A: 1,
		B: 'hello',
	} as const;

	assert.ok(is.enumCase(1, HeterogeneousEnum));
	assert.ok(is.enumCase('hello', HeterogeneousEnum));
	assert.strictEqual(is.enumCase('A', HeterogeneousEnum), false);
	/* eslint-enable @typescript-eslint/naming-convention */
});

test('is.directInstanceOf', () => {
	const error = new Error('fixture');
	const errorSubclass = new ErrorSubclassFixture();

	assert.ok(is.directInstanceOf(error, Error));
	assert.ok(is.directInstanceOf(errorSubclass, ErrorSubclassFixture));
	isAssert.directInstanceOf(error, Error);
	isAssert.directInstanceOf(errorSubclass, ErrorSubclassFixture);

	assert.strictEqual(is.directInstanceOf(error, ErrorSubclassFixture), false);
	assert.strictEqual(is.directInstanceOf(errorSubclass, Error), false);
	assert.throws(() => {
		isAssert.directInstanceOf(error, ErrorSubclassFixture);
	}, TypeError);
	assert.throws(() => {
		isAssert.directInstanceOf(errorSubclass, Error);
	}, TypeError);

	assert.strictEqual(is.directInstanceOf(undefined, Error), false);
	assert.strictEqual(is.directInstanceOf(null, Error), false);
	assert.strictEqual(is.directInstanceOf(5, Number), false);
});

test('is.urlInstance', () => {
	const url = new URL('https://example.com');
	assert.ok(is.urlInstance(url));
	assert.strictEqual(is.urlInstance({}), false);
	assert.strictEqual(is.urlInstance(undefined), false);
	assert.strictEqual(is.urlInstance(null), false);

	isAssert.urlInstance(url);
	assert.throws(() => {
		isAssert.urlInstance({});
	}, TypeError);
	assert.throws(() => {
		isAssert.urlInstance(undefined);
	}, TypeError);
	assert.throws(() => {
		isAssert.urlInstance(null);
	}, TypeError);
});

test('is.urlString', () => {
	const url = 'https://example.com';
	assert.ok(is.urlString(url));
	assert.strictEqual(is.urlString(new URL(url)), false);
	assert.strictEqual(is.urlString({}), false);
	assert.strictEqual(is.urlString(undefined), false);
	assert.strictEqual(is.urlString(null), false);

	isAssert.urlString(url);
	assert.throws(() => {
		isAssert.urlString(new URL(url));
	}, TypeError);
	assert.throws(() => {
		isAssert.urlString({});
	}, TypeError);
	assert.throws(() => {
		isAssert.urlString(undefined);
	}, TypeError);
	assert.throws(() => {
		isAssert.urlString(null);
	}, TypeError);
});

// Type test for urlString narrowing fix (issue #212)
// This test demonstrates that the fix allows proper type narrowing in both branches
{
	const value: unknown = 'test';

	if (is.urlString(value)) {
		// ✅ In true branch: value is narrowed to UrlString
		expectTypeOf(value).toBe<UrlString>();
		expectTypeOf(value).toBeAssignableTo<string>();
	} else {
		// ✅ In false branch: value remains unknown (not incorrectly narrowed)
		expectTypeOf(value).toBe<unknown>();

		// ✅ Manual narrowing to string still works
		if (typeof value === 'string') {
			expectTypeOf(value).toBe<string>();
		}
	}
}

// Type test for is.nan branded-type narrowing
{
	const value: unknown = NaN;

	if (is.nan(value)) {
		// ✅ In true branch: value is narrowed to the branded NaN type
		expectTypeOf(value).toBe<NaNType>();
		expectTypeOf(value).toBeAssignableTo<number>();
	} else {
		// ✅ In false branch: value remains unknown (not incorrectly narrowed)
		expectTypeOf(value).toBe<unknown>();
	}
}

test('is.truthy', () => {
	assert.ok(is.truthy('unicorn'));
	assert.ok(is.truthy('🦄'));
	assert.ok(is.truthy(new Set()));
	assert.ok(is.truthy(Symbol('🦄')));
	assert.ok(is.truthy(true));
	assert.ok(is.truthy(1));
	assert.ok(is.truthy(1n));

	isAssert.truthy('unicorn');

	isAssert.truthy('🦄');

	isAssert.truthy(new Set());

	isAssert.truthy(Symbol('🦄'));

	isAssert.truthy(true);

	isAssert.truthy(1);

	isAssert.truthy(1n);

	// Checks that `isAssert.truthy` narrow downs boolean type to `true`.
	{
		const booleans = [true, false];
		const function_ = (value: true) => value;
		isAssert.truthy(booleans[0]);
		function_(booleans[0]);
	}

	// Checks that `isAssert.truthy` excludes zero value from number type.
	{
		const bits: Array<0 | 1> = [1, 0, -0];
		const function_ = (value: 1) => value;
		isAssert.truthy(bits[0]);
		function_(bits[0]);
	}

	// Checks that `isAssert.truthy` excludes zero value from bigint type.
	{
		const bits: Array<0n | 1n> = [1n, 0n, -0n];
		const function_ = (value: 1n) => value;
		isAssert.truthy(bits[0]);
		function_(bits[0]);
	}

	// Checks that `isAssert.truthy` excludes empty string from string type.
	{
		const strings: Array<'nonEmpty' | ''> = ['nonEmpty', ''];
		const function_ = (value: 'nonEmpty') => value;
		isAssert.truthy(strings[0]);
		function_(strings[0]);
	}

	// Checks that `isAssert.truthy` excludes undefined from mixed type.
	{
		const maybeUndefineds = ['🦄', undefined];
		const function_ = (value: string) => value;
		isAssert.truthy(maybeUndefineds[0]);
		function_(maybeUndefineds[0]);
	}

	// Checks that `isAssert.truthy` excludes null from mixed type.
	{
		const maybeNulls = ['🦄', null];
		const function_ = (value: string) => value;
		isAssert.truthy(maybeNulls[0]);
		function_(maybeNulls[0]);
	}
});

test('is.falsy', () => {
	assert.ok(is.falsy(false));
	assert.ok(is.falsy(0));
	assert.ok(is.falsy(''));
	assert.ok(is.falsy(null));
	assert.ok(is.falsy(undefined));
	assert.ok(is.falsy(NaN));
	assert.ok(is.falsy(0n));

	isAssert.falsy(false);

	isAssert.falsy(0);

	isAssert.falsy('');

	isAssert.falsy(null);

	isAssert.falsy(undefined);

	isAssert.falsy(NaN);

	isAssert.falsy(0n);

	// Checks that `isAssert.falsy` narrow downs boolean type to `false`.
	{
		const booleans = [false, true];
		const function_ = (value?: false) => value;
		isAssert.falsy(booleans[0]);
		function_(booleans[0]);
	}

	// Checks that `isAssert.falsy` narrows a number to `0` or `NaN`.
	for (const value of [0, -0, NaN]) {
		isAssert.falsy(value);
		expectTypeOf(value).toBe<0 | NaNType>();
	}

	// Checks that `isAssert.falsy` narrow downs bigint type to `0n`.
	{
		const bits = [0n, -0n, 1n];
		const function_ = (value?: 0n) => value;
		isAssert.falsy(bits[0]);
		function_(bits[0]);
		isAssert.falsy(bits[1]);
		function_(bits[1]);
	}

	// Checks that `isAssert.falsy` narrow downs string type to empty string.
	{
		const strings = ['', 'nonEmpty'];
		const function_ = (value?: '') => value;
		isAssert.falsy(strings[0]);
		function_(strings[0]);
	}

	// Checks that `isAssert.falsy` can narrow down mixed type to undefined.
	{
		const maybeUndefineds = [undefined, Symbol('🦄')];
		const function_ = (value: undefined) => value;
		isAssert.falsy(maybeUndefineds[0]);
		function_(maybeUndefineds[0]);
	}

	// Checks that `isAssert.falsy` can narrow down mixed type to null.
	{
		const maybeNulls = [null, Symbol('🦄')];
		// eslint-disable-next-line @typescript-eslint/no-restricted-types
		const function_ = (value?: null) => value;
		isAssert.falsy(maybeNulls[0]);
		function_(maybeNulls[0]);
	}
});

test('is.primitive', () => {
	const primitives: Primitive[] = [
		undefined,
		null,
		'🦄',
		6,
		Infinity,
		-Infinity,
		true,
		false,
		Symbol('🦄'),
		6n,
	];

	for (const element of primitives) {
		assert.ok(is.primitive(element));
		isAssert.primitive(element);
	}
});

test('is.integer supplemental', () => {
	assert.strictEqual(is.integer(1.4), false);
	assert.throws(() => {
		isAssert.integer(1.4);
	}, TypeError);
});

test('is.safeInteger supplemental', () => {
	assert.strictEqual(is.safeInteger(2 ** 53), false);
	assert.strictEqual(is.safeInteger(-(2 ** 53)), false);
	assert.throws(() => {
		isAssert.safeInteger(2 ** 53);
	}, TypeError);
	assert.throws(() => {
		isAssert.safeInteger(-(2 ** 53));
	}, TypeError);
});

test('is.iterable', () => {
	assert.ok(is.iterable(''));
	assert.ok(is.iterable([]));
	assert.ok(is.iterable(new Map()));
	assert.strictEqual(is.iterable(null), false);
	assert.strictEqual(is.iterable(undefined), false);
	assert.strictEqual(is.iterable(0), false);
	assert.strictEqual(is.iterable(NaN), false);
	assert.strictEqual(is.iterable(Infinity), false);
	assert.strictEqual(is.iterable({}), false);

	isAssert.iterable('');
	isAssert.iterable([]);
	isAssert.iterable(new Map());
	assert.throws(() => {
		isAssert.iterable(null);
	}, TypeError);
	assert.throws(() => {
		isAssert.iterable(undefined);
	}, TypeError);
	assert.throws(() => {
		isAssert.iterable(0);
	}, TypeError);
	assert.throws(() => {
		isAssert.iterable(NaN);
	}, TypeError);
	assert.throws(() => {
		isAssert.iterable(Infinity);
	}, TypeError);
	assert.throws(() => {
		isAssert.iterable({});
	}, TypeError);
});

test('is.asyncIterable', () => {
	assert.ok(is.asyncIterable({
		[Symbol.asyncIterator]() {},
	}));

	assert.strictEqual(is.asyncIterable(null), false);
	assert.strictEqual(is.asyncIterable(undefined), false);
	assert.strictEqual(is.asyncIterable(0), false);
	assert.strictEqual(is.asyncIterable(NaN), false);
	assert.strictEqual(is.asyncIterable(Infinity), false);
	assert.strictEqual(is.asyncIterable({}), false);

	isAssert.asyncIterable({
		[Symbol.asyncIterator]() {},
	});

	assert.throws(() => {
		isAssert.asyncIterable(null);
	}, TypeError);
	assert.throws(() => {
		isAssert.asyncIterable(undefined);
	}, TypeError);
	assert.throws(() => {
		isAssert.asyncIterable(0);
	}, TypeError);
	assert.throws(() => {
		isAssert.asyncIterable(NaN);
	}, TypeError);
	assert.throws(() => {
		isAssert.asyncIterable(Infinity);
	}, TypeError);
	assert.throws(() => {
		isAssert.asyncIterable({});
	}, TypeError);
});

test('is.class', () => {
	class Foo {} // eslint-disable-line @typescript-eslint/no-extraneous-class

	// Note: Using new Function to test a minified class (no whitespace in source)
	const minifiedClass = new Function('return class{};'); // eslint-disable-line no-new-func

	const classDeclarations = [
		Foo,
		class Bar extends Foo {},
		minifiedClass(),
		class extends Foo {
			static override toString() {
				return '🦄';
			}
		},
	];

	for (const classDeclaration of classDeclarations) {
		assert.ok(is.class(classDeclaration));

		isAssert.class(classDeclaration);
	}
});

test('is.typedArray', () => {
	const typedArrays: TypedArray[] = [
		new Int8Array(),
		new Uint8Array(),
		new Uint8ClampedArray(),
		new Int16Array(),
		new Uint16Array(),
		new Int32Array(),
		new Uint32Array(),
		new Float32Array(),
		new Float64Array(),
		new BigInt64Array(),
		new BigUint64Array(),
	];

	for (const item of typedArrays) {
		assert.ok(is.typedArray(item));

		isAssert.typedArray(item);
	}

	assert.strictEqual(is.typedArray(new ArrayBuffer(1)), false);
	assert.strictEqual(is.typedArray([]), false);
	assert.strictEqual(is.typedArray({}), false);

	assert.throws(() => {
		isAssert.typedArray(new ArrayBuffer(1));
	}, TypeError);
	assert.throws(() => {
		isAssert.typedArray([]);
	}, TypeError);
	assert.throws(() => {
		isAssert.typedArray({});
	}, TypeError);
});

test('is.arrayLike', () => {
	(function () {
		assert.ok(is.arrayLike(arguments)); // eslint-disable-line prefer-rest-params
		isAssert.arrayLike(arguments); // eslint-disable-line prefer-rest-params
	})();

	assert.ok(is.arrayLike([]));
	assert.ok(is.arrayLike('unicorn'));

	assert.strictEqual(is.arrayLike({}), false);
	assert.strictEqual(is.arrayLike(() => {}), false);
	assert.strictEqual(is.arrayLike(new Map()), false);

	isAssert.arrayLike([]);
	isAssert.arrayLike('unicorn');

	assert.throws(() => {
		isAssert.arrayLike({});
	}, TypeError);
	assert.throws(() => {
		isAssert.arrayLike(() => {});
	}, TypeError);
	assert.throws(() => {
		isAssert.arrayLike(new Map());
	}, TypeError);
});

test('is.tupleLike', () => {
	(function () {
		assert.strictEqual(is.tupleLike(arguments, []), false); // eslint-disable-line prefer-rest-params
	})();

	assert.ok(is.tupleLike([], []));
	assert.ok(is.tupleLike([1, '2', true, {}, [], undefined, null], [is.number, is.string, is.boolean, is.object, is.array, is.undefined, is.nullOrUndefined]));
	assert.strictEqual(is.tupleLike('unicorn', [is.string]), false);

	assert.strictEqual(is.tupleLike({}, []), false);
	assert.strictEqual(is.tupleLike(() => {}, [is.function]), false);
	assert.strictEqual(is.tupleLike(new Map(), [is.map]), false);

	assert.throws(function () {
		isAssert.tupleLike(arguments, []); // eslint-disable-line prefer-rest-params
	}, TypeError);

	isAssert.tupleLike([], []);
	assert.throws(() => {
		isAssert.tupleLike('unicorn', [is.string]);
	}, TypeError);

	assert.throws(() => {
		isAssert.tupleLike({}, [is.object]);
	}, TypeError);
	assert.throws(() => {
		isAssert.tupleLike(() => {}, [is.function]);
	}, TypeError);
	assert.throws(() => {
		isAssert.tupleLike(new Map(), [is.map]);
	}, TypeError);

	{
		const tuple = [[false, 'unicorn'], 'string', true];

		if (is.tupleLike(tuple, [is.array, is.string, is.boolean])) {
			if (is.tupleLike(tuple[0], [is.boolean, is.string])) { // eslint-disable-line unicorn/no-lonely-if
				const value = tuple[0][1];
				expectTypeOf(value).toBe<string>();
			}
		}
	}

	{
		const tuple = [{isTest: true}, '1', true, null];

		if (is.tupleLike(tuple, [is.nonEmptyObject, is.string, is.boolean, is.null])) {
			const value = tuple[0];
			expectTypeOf(value).toBe<Record<string | number | symbol, unknown>>();
		}
	}

	{
		const tuple = [1, '1', true, null, undefined];

		if (is.tupleLike(tuple, [is.number, is.string, is.boolean, is.null, is.undefined])) {
			const numericValue = tuple[0];
			const stringValue = tuple[1];
			const booleanValue = tuple[2];
			const nullValue = tuple[3];
			const undefinedValue = tuple[4];
			expectTypeOf(numericValue).toBe<number>();
			expectTypeOf(stringValue).toBe<string>();
			expectTypeOf(booleanValue).toBe<boolean>();
			// eslint-disable-next-line @typescript-eslint/no-restricted-types
			expectTypeOf(nullValue).toBe<null>();
			expectTypeOf(undefinedValue).toBe<undefined>();
		}
	}
});

test('is.inRange', () => {
	const x = 3;

	assert.ok(is.inRange(x, [0, 5]));
	assert.ok(is.inRange(x, [5, 0]));
	assert.ok(is.inRange(x, [-5, 5]));
	assert.ok(is.inRange(x, [5, -5]));
	assert.strictEqual(is.inRange(x, [4, 8]), false);
	assert.ok(is.inRange(-7, [-5, -10]));
	assert.ok(is.inRange(-5, [-5, -10]));
	assert.ok(is.inRange(-10, [-5, -10]));

	assert.ok(is.inRange(x, 10));
	assert.ok(is.inRange(0, 0));
	assert.ok(is.inRange(-2, -3));
	assert.strictEqual(is.inRange(x, 2), false);
	assert.strictEqual(is.inRange(-3, -2), false);

	assert.throws(() => {
		// @ts-expect-error invalid argument
		is.inRange(0, []);
	}, TypeError);

	assert.throws(() => {
		// @ts-expect-error invalid argument
		is.inRange(0, [5]);
	}, TypeError);

	assert.throws(() => {
		// @ts-expect-error invalid argument
		is.inRange(0, [1, 2, 3]);
	}, TypeError);

	assert.throws(() => {
		is.inRange(5, [NaN, 10]);
	}, TypeError);

	assert.throws(() => {
		is.inRange(5, [0, NaN]);
	}, TypeError);

	assert.throws(() => {
		// @ts-expect-error invalid argument
		is.inRange(0, [0, null]);
	}, TypeError);

	// @ts-expect-error invalid argument
	assert.strictEqual(is.inRange('3', 10), false);
	// @ts-expect-error invalid argument
	assert.strictEqual(is.inRange('3', [0, 10]), false);

	isAssert.inRange(x, [0, 5]);

	isAssert.inRange(x, [5, 0]);

	isAssert.inRange(x, [-5, 5]);

	isAssert.inRange(x, [5, -5]);

	assert.throws(() => {
		isAssert.inRange(x, [4, 8]);
	}, TypeError);

	isAssert.inRange(-7, [-5, -10]);

	isAssert.inRange(-5, [-5, -10]);

	isAssert.inRange(-10, [-5, -10]);

	isAssert.inRange(x, 10);

	isAssert.inRange(0, 0);

	isAssert.inRange(-2, -3);

	assert.throws(() => {
		isAssert.inRange(x, 2);
	}, TypeError);

	assert.throws(() => {
		isAssert.inRange(-3, -2);
	}, TypeError);

	assert.throws(() => {
		// @ts-expect-error invalid argument
		isAssert.inRange(0, []);
	}, TypeError);

	assert.throws(() => {
		// @ts-expect-error invalid argument
		isAssert.inRange(0, [5]);
	}, TypeError);

	assert.throws(() => {
		// @ts-expect-error invalid argument
		isAssert.inRange(0, [1, 2, 3]);
	}, TypeError);
});

test('the type guards do not throw for JSON data with the name of a method they call', () => {
	for (const json of ['{"constructor": {"isBuffer": true}}', '{"@@observable": true}']) {
		const value: unknown = JSON.parse(json);
		assert.strictEqual(is.buffer(value), false);
		assert.strictEqual(is.observable(value), false);
		assert.strictEqual(is(value), 'Object');
	}
});

test('is.nodeStream rejects an object that only has a `pipe` method', () => {
	assert.strictEqual(is.nodeStream({pipe() {}}), false);
});

test('is.htmlElement supplemental', () => {
	assert.strictEqual(is.htmlElement({nodeType: 1, nodeName: 'div'}), false);
	assert.throws(() => {
		isAssert.htmlElement({nodeType: 1, nodeName: 'div'});
	}, TypeError);

	const tagNames = [
		'div',
		'input',
		'span',
		'img',
		'canvas',
		'script',
	] as const;

	for (const tagName of tagNames) {
		const element = document.createElement(tagName);
		assert.strictEqual(is(element), 'HTMLElement');
	}

	const nonHtmlElements = [
		document.createTextNode('data'),
		document.createProcessingInstruction('xml-stylesheet', 'href="mycss.css" type="text/css"'),
		document.createComment('This is a comment'),
		document,
		document.implementation.createDocumentType('svg:svg', '-//W3C//DTD SVG 1.1//EN', 'https://www.w3.org/Graphics/SVG/1.1/DTD/svg11.dtd'),
		document.createDocumentFragment(),
	] as const;

	for (const element of nonHtmlElements) {
		assert.throws(() => {
			isAssert.htmlElement(element);
		}, TypeError);
	}

	assert.strictEqual(is.htmlElement(document.createElementNS('http://www.w3.org/2000/svg', 'svg')), false);
});

test('is.evenInteger', () => {
	for (const element of [-6, 2, 4]) {
		assert.ok(is.evenInteger(element));
		isAssert.evenInteger(element);
	}

	for (const element of [-3, 1, 5]) {
		assert.strictEqual(is.evenInteger(element), false);
		assert.throws(() => {
			isAssert.evenInteger(element);
		}, TypeError);
	}
});

test('is.oddInteger', () => {
	for (const element of [-5, 7, 13]) {
		assert.ok(is.oddInteger(element));
		isAssert.oddInteger(element);
	}

	for (const element of [-8, 8, 10]) {
		assert.strictEqual(is.oddInteger(element), false);
		assert.throws(() => {
			isAssert.oddInteger(element);
		}, TypeError);
	}
});

test('is.nonEmptyArray', () => {
	assert.ok(is.nonEmptyArray([1, 2, 3]));
	assert.strictEqual(is.nonEmptyArray([]), false);
	assert.strictEqual(is.nonEmptyArray(new Array()), false); // eslint-disable-line @typescript-eslint/no-array-constructor

	isAssert.nonEmptyArray([1, 2, 3]);
	assert.throws(() => {
		isAssert.nonEmptyArray([]);
	}, TypeError);
	assert.throws(() => {
		isAssert.nonEmptyArray(new Array()); // eslint-disable-line @typescript-eslint/no-array-constructor
	}, TypeError);

	{
		const strings = ['🦄', 'unicorn'] as string[] | undefined;
		const function_ = (value: string) => value;

		if (is.nonEmptyArray(strings)) {
			const value = strings[0];
			function_(value);
		}
	}

	{
		const mixed = ['🦄', 'unicorn', 1, 2];
		const function_ = (value: string | number) => value;

		if (is.nonEmptyArray(mixed)) {
			const value = mixed[0];
			function_(value);
		}
	}

	{
		const arrays = [['🦄'], ['unicorn']];
		const function_ = (value: string[]) => value;

		if (is.nonEmptyArray(arrays)) {
			const value = arrays[0];
			function_(value);
		}
	}

	{
		const strings = ['🦄', 'unicorn'] as string[] | undefined;
		const function_ = (value: string) => value;

		isAssert.nonEmptyArray(strings);

		const value = strings[0];
		function_(value);
	}

	{
		const mixed = ['🦄', 'unicorn', 1, 2];
		const function_ = (value: string | number) => value;

		isAssert.nonEmptyArray(mixed);

		const value = mixed[0];
		function_(value);
	}

	{
		const arrays = [['🦄'], ['unicorn']];
		const function_ = (value: string[]) => value;

		isAssert.nonEmptyArray(arrays);

		const value = arrays[0];
		function_(value);
	}
});

test('is.emptyString supplemental', () => {
	assert.strictEqual(is.emptyString('🦄'), false);
	assert.throws(() => {
		isAssert.emptyString('🦄');
	}, TypeError);
});

test('is.emptyStringOrWhitespace supplemental', () => {
	assert.ok(is.emptyStringOrWhitespace('  '));
	assert.strictEqual(is.emptyStringOrWhitespace('🦄'), false);
	assert.strictEqual(is.emptyStringOrWhitespace('unicorn'), false);

	isAssert.emptyStringOrWhitespace('  ');
	assert.throws(() => {
		isAssert.emptyStringOrWhitespace('🦄');
	}, TypeError);
	assert.throws(() => {
		isAssert.emptyStringOrWhitespace('unicorn');
	}, TypeError);

	let value = 'test'; // eslint-disable-line prefer-const -- can't use `const` here because then it will be inferred as `never` in the `if` block
	if (is.emptyStringOrWhitespace(value)) {
		expectTypeOf(value).toBe<'' | Whitespace>(); // Should be inferred as `'' | Whitespace` and not `never`
	} else {
		expectTypeOf(value).toBe<string>(); // Should be inferred as `string` and not `never`
	}
});

test('is.nonEmptyString', () => {
	assert.strictEqual(is.nonEmptyString(''), false);
	assert.strictEqual(is.nonEmptyString(String()), false);
	assert.ok(is.nonEmptyString('🦄'));

	assert.throws(() => {
		isAssert.nonEmptyString('');
	}, TypeError);
	assert.throws(() => {
		isAssert.nonEmptyString(String());
	}, TypeError);
	isAssert.nonEmptyString('🦄');
});

test('is.nonEmptyStringAndNotWhitespace', () => {
	assert.strictEqual(is.nonEmptyStringAndNotWhitespace(' '), false);
	assert.ok(is.nonEmptyStringAndNotWhitespace('🦄'));

	for (const value of [null, undefined, 5, NaN, {}, []]) {
		assert.strictEqual(is.nonEmptyStringAndNotWhitespace(value), false);

		assert.throws(() => {
			isAssert.nonEmptyStringAndNotWhitespace(value);
		}, TypeError);
	}

	assert.throws(() => {
		isAssert.nonEmptyStringAndNotWhitespace('');
	}, TypeError);

	isAssert.nonEmptyStringAndNotWhitespace('🦄');
});

test('is.emptyObject', () => {
	assert.ok(is.emptyObject({}));
	assert.ok(is.emptyObject(new Object())); // eslint-disable-line no-object-constructor
	assert.strictEqual(is.emptyObject({unicorn: '🦄'}), false);
	assert.strictEqual(is.emptyObject(function () {}), false); // eslint-disable-line prefer-arrow-callback
	assert.strictEqual(is.emptyObject(() => {}), false);
	assert.strictEqual(is.emptyObject(class Foo {}), false); // eslint-disable-line @typescript-eslint/no-extraneous-class
	assert.strictEqual(is.emptyObject([]), false);
	assert.strictEqual(is.emptyObject(['unicorn']), false);

	isAssert.emptyObject({});
	isAssert.emptyObject(new Object()); // eslint-disable-line no-object-constructor
	assert.throws(() => {
		isAssert.emptyObject({unicorn: '🦄'});
	}, TypeError);
	assert.throws(() => {
		isAssert.emptyObject(function () {}); // eslint-disable-line prefer-arrow-callback
	}, TypeError);
});

test('is.nonEmptyObject', () => {
	const foo = {};
	is.nonEmptyObject(foo);

	assert.strictEqual(is.nonEmptyObject({}), false);
	assert.strictEqual(is.nonEmptyObject(new Object()), false); // eslint-disable-line no-object-constructor
	assert.ok(is.nonEmptyObject({unicorn: '🦄'}));

	assert.strictEqual(is.nonEmptyObject([]), false);
	assert.strictEqual(is.nonEmptyObject(['unicorn']), false);

	const functionWithProperty = function () {};
	(functionWithProperty as any).custom = 'value';
	assert.strictEqual(is.nonEmptyObject(functionWithProperty), false);

	assert.throws(() => {
		isAssert.nonEmptyObject({});
	}, TypeError);
	assert.throws(() => {
		isAssert.nonEmptyObject(new Object()); // eslint-disable-line no-object-constructor
	}, TypeError);
	isAssert.nonEmptyObject({unicorn: '🦄'});
});

test('is.nonEmptySet', () => {
	const temporarySet = new Set();
	assert.strictEqual(is.nonEmptySet(temporarySet), false);
	assert.throws(() => {
		isAssert.nonEmptySet(temporarySet);
	}, TypeError);

	temporarySet.add(1);
	assert.ok(is.nonEmptySet(temporarySet));
	isAssert.nonEmptySet(temporarySet);
});

test('is.nonEmptyMap', () => {
	const temporaryMap = new Map();
	assert.strictEqual(is.nonEmptyMap(temporaryMap), false);
	assert.throws(() => {
		isAssert.nonEmptyMap(temporaryMap);
	}, TypeError);

	temporaryMap.set('unicorn', '🦄');
	assert.ok(is.nonEmptyMap(temporaryMap));
	isAssert.nonEmptyMap(temporaryMap);
});

test('is.propertyKey', () => {
	assert.ok(is.propertyKey('key'));
	assert.ok(is.propertyKey(42));
	assert.ok(is.propertyKey(Symbol('')));

	assert.strictEqual(is.propertyKey(null), false);
	assert.strictEqual(is.propertyKey(undefined), false);
	assert.strictEqual(is.propertyKey(true), false);
	assert.strictEqual(is.propertyKey({}), false);
	assert.strictEqual(is.propertyKey([]), false);
	assert.strictEqual(is.propertyKey(new Map()), false);
	assert.strictEqual(is.propertyKey(new Set()), false);

	// AssertPropertyKey should narrow to PropertyKey (string | number | symbol), not just number
	const symbolValue: unknown = Symbol('test');
	assertPropertyKey(symbolValue);
	expectTypeOf(symbolValue).toBe<PropertyKey>();
});

test('is.any', () => {
	assert.ok(is.any(is.string, {}, true, '🦄'));
	assert.ok(is.any(is.object, false, {}, 'unicorns'));
	assert.strictEqual(is.any(is.boolean, '🦄', [], 3), false);
	assert.strictEqual(is.any(is.integer, true, 'lol', {}), false);
	assert.ok(is.any([is.string, is.number], {}, true, '🦄'));
	assert.strictEqual(is.any([is.boolean, is.number], 'unicorns', [], new Map()), false);
	assert.strictEqual(typeof is.any([is.string, is.number]), 'function');

	assert.throws(() => {
		is.any(null as any, true);
	}, TypeError);

	assert.throws(() => {
		is.any([], 'value');
	}, TypeError);

	assert.throws(() => {
		is.any(is.string);
	}, TypeError);

	isAssert.any(is.string, {}, true, '🦄');

	isAssert.any(is.object, false, {}, 'unicorns');

	assert.throws(() => {
		isAssert.any([is.string, is.number]);
	}, TypeError);

	assert.throws(() => {
		isAssert.any(is.boolean, '🦄', [], 3);
	}, TypeError);

	assert.throws(() => {
		isAssert.any(is.integer, true, 'lol', {});
	}, TypeError);

	assert.throws(() => {
		isAssert.any(null as any, true);
	}, TypeError);

	assert.throws(() => {
		isAssert.any([], 'value');
	}, TypeError);

	assert.throws(() => {
		isAssert.any(is.string);
	}, TypeError);

	assert.throws(() => {
		isAssert.any(is.string, 1, 2, 3);
	}, {
		// Includes expected type and removes duplicates from received types:
		// eslint-disable-next-line prefer-regex-literals
		message: new RegExp('Expected values which are `string`. Received values of type `number`.', 'v'),
	});

	assert.throws(() => {
		isAssert.any(is.string, 1, [4]);
	}, {
		// Includes expected type and lists all received types:
		// eslint-disable-next-line prefer-regex-literals
		message: new RegExp('Expected values which are `string`. Received values of types `number` and `Array`.', 'v'),
	});

	assert.throws(() => {
		isAssert.any([is.string, is.nullOrUndefined], 1);
	}, {
		// Handles array as first argument:
		// eslint-disable-next-line prefer-regex-literals
		message: new RegExp('Expected values which are `string` or `null or undefined`. Received values of type `number`.', 'v'),
	});

	assert.throws(() => {
		isAssert.any([is.string, is.number, is.boolean], null, undefined, NaN);
	}, {
		// Handles more than 2 expected and received types:
		// eslint-disable-next-line prefer-regex-literals
		message: new RegExp('Expected values which are `string`, `number`, or `boolean`. Received values of types `null`, `undefined`, and `NaN`.', 'v'),
	});

	assert.throws(() => {
		isAssert.any(() => false, 1);
	}, {
		// Default type assertion message
		// eslint-disable-next-line prefer-regex-literals
		message: new RegExp('Expected values which are `predicate returns truthy for any value`.', 'v'),
	});
});

test('is.all', () => {
	assert.ok(is.all(is.object, {}, new Set(), new Map()));
	assert.ok(is.all(is.boolean, true, false));
	assert.strictEqual(is.all(is.string, '🦄', []), false);
	assert.strictEqual(is.all(is.set, new Map(), {}), false);

	assert.ok(is.all(is.array, ['1'], ['2']));
	assert.ok(is.all([is.string, is.nonEmptyString], '🦄', 'unicorns'));
	assert.strictEqual(is.all([is.string, is.number], '🦄'), false);

	assert.throws(() => {
		is.all(null as any, true);
	}, TypeError);

	assert.throws(() => {
		is.all([], 'value');
	}, TypeError);

	assert.throws(() => {
		is.all(is.string);
	}, TypeError);

	isAssert.all(is.object, {}, new Set(), new Map());

	isAssert.all(is.boolean, true, false);

	assert.throws(() => {
		isAssert.all([is.string, is.number]);
	}, TypeError);

	isAssert.all([is.string, is.nonEmptyString], '🦄', 'unicorns');

	assert.throws(() => {
		isAssert.all(is.string, '🦄', []);
	}, TypeError);

	assert.throws(() => {
		isAssert.all([is.string, is.number], '🦄');
	}, TypeError);

	assert.throws(() => {
		isAssert.all(is.set, new Map(), {});
	}, TypeError);

	assert.throws(() => {
		isAssert.all(null as any, true);
	}, TypeError);

	assert.throws(() => {
		isAssert.all([], 'value');
	}, TypeError);

	assert.throws(() => {
		isAssert.all(is.string);
	}, TypeError);

	assert.throws(() => {
		isAssert.all(is.string, 1, 2, 3);
	}, {
		// Includes expected type and removes duplicates from received types:
		// eslint-disable-next-line prefer-regex-literals
		message: new RegExp('Expected values which are `string`. Received values of type `number`.', 'v'),
	});

	assert.throws(() => {
		isAssert.all(is.string, 1, [4]);
	}, {
		// Includes expected type and lists all received types:
		// eslint-disable-next-line prefer-regex-literals
		message: new RegExp('Expected values which are `string`. Received values of types `number` and `Array`.', 'v'),
	});

	assert.throws(() => {
		isAssert.all(() => false, 1);
	}, {
		// Default type assertion message
		// eslint-disable-next-line prefer-regex-literals
		message: new RegExp('Expected values which are `predicate returns truthy for all values`.', 'v'),
	});
});

test('is.any as predicate factory', () => {
	// Returns a type guard function when called with only predicates
	const isStringOrNumber = is.any([is.string, is.number]);
	assert.strictEqual(typeof isStringOrNumber, 'function');
	assert.ok(isStringOrNumber('hello'));
	assert.ok(isStringOrNumber(123));
	assert.strictEqual(isStringOrNumber(true), false);
	assert.strictEqual(isStringOrNumber({}), false);

	// Type narrowing works correctly (compile-time check)
	const value: unknown = 'test';
	assert.ok(isStringOrNumber(value));
	// TypeScript should narrow to string | number
	expectTypeOf(value).toBe<string | number>();

	// Works with is.optional
	assert.ok(is.optional(undefined, is.any([is.string, is.number])));
	assert.ok(is.optional('test', is.any([is.string, is.number])));
	assert.ok(is.optional(42, is.any([is.string, is.number])));
	assert.strictEqual(is.optional(true, is.any([is.string, is.number])), false);

	const predicateArray: Predicate[] = [is.string, is.number];
	const isStringOrNumberFromArray = is.any(predicateArray);
	assert.strictEqual(typeof isStringOrNumberFromArray, 'function');
	assert.ok(isStringOrNumberFromArray('hello'));
	assert.ok(isStringOrNumberFromArray(123));
	assert.strictEqual(isStringOrNumberFromArray(true), false);

	// Type narrowing with is.optional (compile-time check)
	const optionalValue: unknown = undefined;
	assert.ok(is.optional(optionalValue, is.any([is.string, is.number])));
	// TypeScript should narrow to string | number | undefined
	expectTypeOf(optionalValue).toBe<string | number | undefined>();

	// Works with more predicates
	const isStringOrNumberOrBoolean = is.any([is.string, is.number, is.boolean]);
	assert.ok(isStringOrNumberOrBoolean('hello'));
	assert.ok(isStringOrNumberOrBoolean(123));
	assert.ok(isStringOrNumberOrBoolean(true));
	assert.strictEqual(isStringOrNumberOrBoolean({}), false);

	assert.throws(() => {
		is.any([is.string, 123 as any]);
	}, TypeError);
});

test('is.all as predicate factory', () => {
	// Returns a type guard function when called with only predicates
	const isArrayAndNonEmpty = is.all([is.array, is.nonEmptyArray]);
	assert.strictEqual(typeof isArrayAndNonEmpty, 'function');
	assert.ok(isArrayAndNonEmpty(['hello']));
	assert.strictEqual(isArrayAndNonEmpty([]), false);
	assert.strictEqual(isArrayAndNonEmpty('hello'), false);

	// Type narrowing works correctly
	const value: unknown = ['test'];
	assert.ok(isArrayAndNonEmpty(value));
	// TypeScript should narrow to the intersection type
	assert.ok(Array.isArray(value));
	assert.ok(value.length > 0);

	// Works with is.optional
	assert.ok(is.optional(undefined, is.all([is.object, is.plainObject])));
	assert.ok(is.optional({foo: 'bar'}, is.all([is.object, is.plainObject])));
	assert.strictEqual(is.optional([], is.all([is.object, is.plainObject])), false);

	assert.throws(() => {
		is.all([is.string, 123 as any]);
	}, TypeError);
});

test('is.formData supplemental', () => {
	const data = new window.FormData();
	assert.ok(is.formData(data));
	assert.strictEqual(is.formData({}), false);
	assert.strictEqual(is.formData(undefined), false);
	assert.strictEqual(is.formData(null), false);

	isAssert.formData(data);
	assert.throws(() => {
		isAssert.formData({});
	}, TypeError);
	assert.throws(() => {
		isAssert.formData(undefined);
	}, TypeError);
	assert.throws(() => {
		isAssert.formData(null);
	}, TypeError);
});

test('is.urlSearchParams', () => {
	const searchParameters = new URLSearchParams();
	assert.ok(is.urlSearchParams(searchParameters));
	assert.strictEqual(is.urlSearchParams({}), false);
	assert.strictEqual(is.urlSearchParams(undefined), false);
	assert.strictEqual(is.urlSearchParams(null), false);

	isAssert.urlSearchParams(searchParameters);
	assert.throws(() => {
		isAssert.urlSearchParams({});
	}, TypeError);
	assert.throws(() => {
		isAssert.urlSearchParams(undefined);
	}, TypeError);
	assert.throws(() => {
		isAssert.urlSearchParams(null);
	}, TypeError);
});

test('is.validDate', () => {
	assert.ok(is.validDate(new Date()));
	assert.strictEqual(is.validDate(new Date('x')), false);
	isAssert.validDate(new Date());
	assert.throws(() => {
		isAssert.validDate(new Date('x'));
	}, TypeError);
});

test('is.validLength', () => {
	assert.ok(is.validLength(1));
	assert.ok(is.validLength(0));
	assert.strictEqual(is.validLength(-1), false);
	assert.strictEqual(is.validLength(0.1), false);
	isAssert.validLength(1);
	assert.throws(() => {
		isAssert.validLength(-1);
	}, TypeError);
	assert.throws(() => {
		isAssert.validLength(0.1);
	}, TypeError);
});

test('is.whitespaceString', () => {
	assert.ok(is.whitespaceString(' '));
	assert.ok(is.whitespaceString(' '.repeat(3)));
	assert.ok(is.whitespaceString(' 　 '));
	assert.ok(is.whitespaceString('\u{3000}'));
	assert.ok(is.whitespaceString('　'));
	assert.strictEqual(is.whitespaceString(''), false);
	assert.strictEqual(is.whitespaceString('-'), false);
	assert.strictEqual(is.whitespaceString(' hi '), false);

	isAssert.whitespaceString(' ');
	assert.throws(() => {
		isAssert.whitespaceString('');
	}, TypeError);
	assert.throws(() => {
		isAssert.whitespaceString(' hi ');
	}, TypeError);
});

test('assert', () => {
	// Contrived test showing that TypeScript acknowledges the type assertion in `isAssert.number()`.
	// Real-world usage includes asserting user input. Check both number and string inputs.
	const multiplyByThousand = (value: unknown): number => {
		// Narrow the type to number, or throw an error at runtime for non-numbers.
		isAssert.number(value);

		// Both the type and runtime value is number.
		return 1000 * value;
	};

	// The number input yields a numeric result.
	assert.strictEqual(multiplyByThousand(2), 2000);

	// The string input trips the assertion.
	assert.throws(() => {
		multiplyByThousand('2');
	}, TypeError);
});

test('custom assertion message', () => {
	const message = 'Custom error message';

	const assertThrowsTypeErrorWithMessage = (assertion: () => void) => {
		// `node:assert` does not verify the error class when matching only on `{message}`.
		assert.throws(assertion, error => {
			assert.ok(error instanceof TypeError);
			assert.strictEqual(error.message, message);
			return true;
		});
	};

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.array(undefined, undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.arrayBuffer(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.arrayLike(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.asyncFunction(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.asyncGenerator(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.asyncGeneratorFunction(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.asyncIterable(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.bigInt64Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.bigUint64Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.bigint(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.blob(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.boolean(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.boundFunction(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.buffer(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.class(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.dataView(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.date(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.directInstanceOf(undefined, Error, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.emptyArray(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.emptyMap(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.emptyObject(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.emptySet(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.emptyString(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.emptyStringOrWhitespace(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		// eslint-disable-next-line @typescript-eslint/naming-convention -- Mirrors an empty TypeScript enum.
		const Enum = {};
		isAssert.enumCase('invalid', Enum, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.error(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.evenInteger(33, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.falsy(true, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.finiteNumber(Infinity, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.float32Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.float64Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.formData(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.function(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.generator(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.generatorFunction(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.htmlElement(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.inRange(5, [1, 2], message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.infinite(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.int16Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.int32Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.int8Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.integer(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.iterable(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.map(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nan(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nativePromise(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.not.undefined(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.not.string('hello', message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.negativeNumber(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nodeStream(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nonEmptyArray(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nonEmptyMap(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nonEmptyObject(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nonEmptySet(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nonEmptyString(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nonEmptyStringAndNotWhitespace(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nonNegativeNumber(-1, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.null(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.nullOrUndefined(false, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.number(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.numericString(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.object(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.observable(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.oddInteger(42, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.plainObject(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.positiveInteger(0, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.positiveNumber(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.primitive([], message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.promise(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.propertyKey(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.regExp(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.safeInteger(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.set(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.sharedArrayBuffer(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.string(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.symbol(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.truthy(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.tupleLike(undefined, [], message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.typedArray(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.uint16Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.uint32Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.uint8Array(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.uint8ClampedArray(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.undefined(false, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.urlInstance(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.urlSearchParams(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.urlString(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.validDate(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.validLength(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.weakMap(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.weakRef(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.weakSet(undefined, message);
	});

	assertThrowsTypeErrorWithMessage(() => {
		isAssert.whitespaceString(undefined, message);
	});
});

test('isAssert.not.undefined', () => {
	assert.throws(() => {
		isAssert.not.undefined(undefined);
	}, {
		message: 'Expected value which is not `undefined`, received value of type `undefined`.',
	});

	isAssert.not.undefined(null);

	isAssert.not.undefined(false);

	isAssert.not.undefined(0);

	isAssert.not.undefined('');
});

test('isAssert.not', () => {
	assert.deepStrictEqual(new Set(keysOf(isAssert.not)), new Set(keysOf(notAssertionFixtures)));

	for (const type of keysOf(notAssertionFixtures)) {
		const typeFixtures = notAssertionFixtures[type];
		const {nonFixture, typeDescription} = typeFixtures;
		const testAssert = isAssert.not[type];
		const fixtures = 'fixtures' in typeFixtures ? typeFixtures.fixtures : [typeFixtures.fixture];

		for (const fixture of fixtures) {
			assert.throws(() => {
				testAssert(fixture);
			}, {
				message: `Expected value which is not \`${typeDescription}\`, received value of type \`${is(fixture)}\`.`,
			});
		}

		testAssert(nonFixture);
	}

	assert.strictEqual('number' in isAssert.not, false);
	assert.strictEqual('integer' in isAssert.not, false);
	assert.strictEqual('object' in isAssert.not, false);
	assert.strictEqual('blob' in isAssert.not, false);
	assert.strictEqual('array' in isAssert.not, false);
	assert.strictEqual('date' in isAssert.not, false);
	assert.strictEqual('function' in isAssert.not, false);
	assert.strictEqual('map' in isAssert.not, false);
	assert.strictEqual('set' in isAssert.not, false);
});

test('isAssert.not edge cases', () => {
	isAssert.not.null(undefined);
	assert.throws(() => {
		isAssert.not.null(null);
	}, TypeError);
});

test('is.optional', () => {
	assert.ok(is.optional(undefined, is.string));
	assert.ok(is.optional('🦄', is.string));
	assert.strictEqual(is.optional(123, is.string), false);
	assert.strictEqual(is.optional(null, is.string), false);
});

test('isAssert.optional', () => {
	isAssert.optional(undefined, isAssert.string);
	isAssert.optional('🦄', isAssert.string);

	assert.throws(() => {
		isAssert.optional(123, isAssert.string);
	}, TypeError);

	assert.throws(() => {
		isAssert.optional(null, isAssert.string);
	}, TypeError);
});
