"use strict";
var CensusArbiter = require('./CensusArbiter.js');
var rules = require('./rules.js');

class CensusData {
	constructor() {
		this.districts = [];
		for (var i = 0; i < rules.DISTRICT_COUNT; i++) {
			this.districts.push({
				n: i,
				clr: '',
				lvl: 0,
				callbacks: []
			});
		}
		this.totalColorScores = {
			blue: 0,
			teal: 0,
			white: 0,
			yellow: 0,
			orange: 0,
			red: 0,
			magenta: 0,
			violet: 0
		};

		this.arbiter = new CensusArbiter();
	}

	holdElections() {
		var self = this;
		var changedDistricts = [];
		this.arbiter.holdElections().forEach(function (result) {
			var electionResult = self.registerElectionResults(result[0], result[1], result[2]);
			if (electionResult) changedDistricts.push(electionResult);
		});
		return changedDistricts;
	}

	isKnownColor(name) {
		return Object.prototype.hasOwnProperty.call(this.totalColorScores, name);
	}

	// Apply a district result. Unknown colors ('' / 'none' / undefined) and
	// non-positive levels release the district instead of corrupting the totals.
	registerElectionResults(newClr, newLvl, index) {
		if (index < 0 || index >= this.districts.length) return;
		var known = this.isKnownColor(newClr);
		var level = Number(newLvl);
		if (!known || !isFinite(level) || level <= 0) {
			return this.setDistrict(index, '', 0);
		}
		return this.setDistrict(index, newClr, level);
	}

	setDistrict(index, newClr, newLvl) {
		var district = this.districts[index];
		var oldClr = district.clr;
		var oldLvl = district.lvl || 0;
		var oldKnown = this.isKnownColor(oldClr);
		var newKnown = this.isKnownColor(newClr);

		if (oldClr === newClr) {
			if (newKnown) this.totalColorScores[newClr] += (newLvl - oldLvl);
		} else {
			if (oldKnown) {
				this.totalColorScores[oldClr] -= oldLvl;
				if (this.totalColorScores[oldClr] < 0) this.totalColorScores[oldClr] = 0;
			}
			if (newKnown) this.totalColorScores[newClr] += newLvl;
		}

		var changed = oldClr !== newClr || oldLvl !== newLvl;
		district.clr = newKnown ? newClr : '';
		district.lvl = newKnown ? newLvl : 0;
		if (changed) {
			district.callbacks.forEach(function (callback) { callback(district); });
			return district;
		}
	}

	claimRect(clrName, minX, maxX, minY, maxY, level) {
		if (!this.isKnownColor(clrName)) return;
		minX = clampDistrict(minX);
		maxX = clampDistrict(maxX);
		minY = clampDistrict(minY);
		maxY = clampDistrict(maxY);
		if (minX > maxX) { var swapX = minX; minX = maxX; maxX = swapX; }
		if (minY > maxY) { var swapY = minY; minY = maxY; maxY = swapY; }
		for (var y = minY; y <= maxY; y++) {
			for (var x = minX; x <= maxX; x++) {
				this.setDistrict(x + y * 64, clrName, level);
			}
		}
	}

	playerOwns(x, y, clrName) {
		var index = this.convertXYToIndex(x, y);
		if (index < 0) return false;
		var district = this.districts[index];
		return district.clr === clrName && district.lvl >= rules.MIN_CLAIM_LEVEL;
	}

	ownership() {
		var counts = {
			blue: 0, teal: 0, white: 0, yellow: 0,
			orange: 0, red: 0, magenta: 0, violet: 0
		};
		var min = rules.MIN_CLAIM_LEVEL;
		this.districts.forEach(function (district) {
			if (Object.prototype.hasOwnProperty.call(counts, district.clr) && district.lvl >= min) {
				counts[district.clr] += 1;
			}
		});
		return counts;
	}

	registerVoter(id) {
		this.arbiter.voterIds.push(id);
	}
	deRegisterVoter(id) {
		var index = this.arbiter.voterIds.indexOf(id);
		if (index >= 0) this.arbiter.voterIds.splice(index, 1);
	}
	subscribeToDistrict(x, y, callback) {
		var index = this.convertXYToIndex(x, y);
		if (index < 0) return;
		this.districts[index].callbacks.push(callback);
	}
	unsubscribeFromDistrict(x, y, callback) {
		var index = this.convertXYToIndex(x, y);
		if (index < 0) return;
		var callbackIndex = this.districts[index].callbacks.indexOf(callback);
		if (callbackIndex >= 0) this.districts[index].callbacks.splice(callbackIndex, 1);
	}
	convertXYToIndex(x, y) {
		if (typeof x !== 'number' || typeof y !== 'number' || !isFinite(x) || !isFinite(y)) return -1;
		var dx = Math.floor(x * 0.03125);
		var dy = Math.floor(y * 0.03125);
		if (dx < 0 || dy < 0 || dx > 63 || dy > 63) return -1;
		return dx + dy * 64;
	}
}

function clampDistrict(value) {
	value = Math.floor(value);
	if (value < 0) return 0;
	if (value > 63) return 63;
	return value;
}

module.exports = CensusData;
