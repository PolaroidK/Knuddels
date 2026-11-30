App.visitorDirectoryLimit = 1000;
App.visitorDirectoryNeedsCleanup = true;

App._retainRecentVisitorDirectory = function(directory) {
  var ids = Object.keys(directory), limit = this.visitorDirectoryLimit;
  if (ids.length <= limit) return directory;
  ids.sort(function(left, right) {
    var leftVisit = Number(directory[left] && directory[left].lastVisit) || 0;
    var rightVisit = Number(directory[right] && directory[right].lastVisit) || 0;
    if (leftVisit !== rightVisit) return rightVisit - leftVisit;
    return String(left) < String(right) ? -1 : String(left) > String(right) ? 1 : 0;
  });
  var recent = {};
  for (var i = 0; i < limit; i++) recent[ids[i]] = directory[ids[i]];
  return recent;
};

App._deleteObsoleteVisitorSegments = function(options) {
  options = options || {};
  var key = options.key, activeGeneration = options.activeGeneration, activeCount = options.activeCount;
  var previousGeneration = options.previousGeneration, previousCount = options.previousCount;
  var scanAll = options.scanAll;
  if (typeof KnuddelsServer === 'undefined' || !KnuddelsServer.getPersistence) return false;
  var persistence = KnuddelsServer.getPersistence(), prefix = String(key) + '.segment.';
  if (!persistence.deleteObject) return false;
  try {
    persistence.deleteObject(key);
    if (scanAll) {
      if (!persistence.getObjectKeys) return false;
      var keys = persistence.getObjectKeys();
      for (var i = 0; i < keys.length; i++) {
        var storedKey = String(keys[i]);
        if (storedKey.indexOf(prefix) !== 0) continue;
        var match = /^([01])\.(\d+)$/.exec(storedKey.substring(prefix.length));
        if (!match || Number(match[1]) !== activeGeneration || Number(match[2]) >= activeCount) persistence.deleteObject(storedKey);
      }
    } else if (previousGeneration === 0 || previousGeneration === 1) {
      for (var segmentIndex = 0; segmentIndex < previousCount; segmentIndex++) {
        persistence.deleteObject(prefix + previousGeneration + '.' + segmentIndex);
      }
    }
    return true;
  } catch (error) {
    return false;
  }
};

App._loadVisitorDirectory = function() {
  var index = this._getAppObject(this.persistenceKeys.visitors + '.segments', null);
  if (index) {
    if ((index.generation !== 0 && index.generation !== 1) || typeof index.count !== 'number' ||
        index.count < 0 || index.count % 1 !== 0 || !isFinite(index.count)) throw new Error('visitor-directory: invalid index');
    var result = {};
    for (var i = 0; i < index.count; i++) {
      var segment = this._getAppObject(this.persistenceKeys.visitors + '.segment.' + index.generation + '.' + i, null);
      if (!segment) throw new Error('visitor-directory: missing segment ' + i);
      for (var id in segment) if (Object.prototype.hasOwnProperty.call(segment, id)) result[id] = segment[id];
    }
    return result;
  }
  var directory = this._getAppObject(this.persistenceKeys.visitors, {});
  return directory && typeof directory === 'object' ? directory : {};
};

App._saveVisitorDirectory = function(directory) {
  var key = this.persistenceKeys.visitors, index = this._getAppObject(key + '.segments', null);
  directory = this._retainRecentVisitorDirectory(directory);
  var generation = index && index.generation === 0 ? 1 : 0, segments = [], segment = {};
  var segmentLength = 2, segmentBytes = 2, segmentCount = 0, limit = this.persistencePayloadLimit;
  function utf8Length(text) {
    var bytes = 0;
    for (var i = 0; i < text.length; i++) {
      var code = text.charCodeAt(i);
      if (code < 128) bytes++;
      else if (code < 2048) bytes += 2;
      else if (code >= 55296 && code <= 56319 && i + 1 < text.length) { bytes += 4; i++; }
      else bytes += 3;
    }
    return bytes;
  }
  function appendSegment() {
    if (Object.keys(segment).length) segments.push(segment);
    segment = {};
    segmentLength = 2;
    segmentBytes = 2;
    segmentCount = 0;
  }
  for (var id in directory) if (Object.prototype.hasOwnProperty.call(directory, id)) {
    var value = JSON.stringify(directory[id]);
    if (typeof value === 'undefined') continue;
    var entry = JSON.stringify(id) + ':' + value;
    var entryLength = entry.length, entryBytes = utf8Length(entry);
    var separatorLength = segmentCount ? 1 : 0;
    if (segmentLength + separatorLength + entryLength > limit || segmentBytes + separatorLength + entryBytes > 100000) appendSegment();
    if (segmentLength + entryLength > limit || segmentBytes + entryBytes > 100000) throw new Error('visitor-directory: oversized record');
    segment[id] = directory[id];
    segmentLength += separatorLength + entryLength;
    segmentBytes += separatorLength + entryBytes;
    segmentCount++;
  }
  appendSegment();
  // Write the inactive generation first. A single index write commits the complete snapshot.
  for (var i = 0; i < segments.length; i++) {
    if (!this._setAppObject(key + '.segment.' + generation + '.' + i, segments[i])) {
      throw new Error('visitor-directory: segment write failed ' + i);
    }
  }
  if (!this._setAppObject(key + '.segments', { generation: generation, count: segments.length })) {
    throw new Error('visitor-directory: commit failed');
  }
  if (this._deleteObsoleteVisitorSegments({
    key: key,
    activeGeneration: generation,
    activeCount: segments.length,
    previousGeneration: index && index.generation,
    previousCount: index && index.count,
    scanAll: this.visitorDirectoryNeedsCleanup
  })) {
    this.visitorDirectoryNeedsCleanup = false;
  } else {
    this.visitorDirectoryNeedsCleanup = true;
  }
  return true;
};

App._removeDeletedVisitor = function(userId) {
  var directory = this._loadVisitorDirectory(), key = String(userId);
  if (!Object.prototype.hasOwnProperty.call(directory, key)) {
    if (this.visitorDirectoryNeedsCleanup) this._saveVisitorDirectory(directory);
    return !this.visitorDirectoryNeedsCleanup;
  }
  delete directory[key];
  this._saveVisitorDirectory(directory);
  return !this.visitorDirectoryNeedsCleanup;
};
