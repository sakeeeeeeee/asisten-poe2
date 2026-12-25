-- What the engine can do. `api.methods` holds the methods of the JSON
-- protocol; each takes the `params` object of the request. To answer with a
-- specific error, raise a table: error({ code = "...", message = "..." }).

local json = require("dkjson")

local api = { methods = {} }

-- The numbers the app shows, under PoB's own names.
local STATS = {
	"Life", "EnergyShield",
	"FireResist", "ColdResist", "LightningResist", "ChaosResist",
	"PhysicalMaximumHitTaken", "FireMaximumHitTaken", "ColdMaximumHitTaken",
	"LightningMaximumHitTaken", "ChaosMaximumHitTaken",
	"CombinedDPS", "FullDPS",
}

-- Largest relative difference that still counts as rounding.
local TOLERANCE = 0.0001

-- JSON has no infinity, but PoB does: with Chaos Inoculation the maximum chaos
-- hit is infinite. This stands in for it and still compares as the largest.
local INFINITE = 1e308

-- A value PoB does not have, or that is not a number, becomes 0.
local function toJsonNumber(value)
	if type(value) ~= "number" or value ~= value then
		return 0
	end
	return math.max(-INFINITE, math.min(INFINITE, value))
end

local function badBuild(message)
	error({ code = "bad_build", message = message })
end

-- Returns the Build element of a PoB build file.
local function parseBuild(xml)
	local document, message = common.xml.ParseXML(xml)
	if not document then
		badBuild("broken XML: " .. message)
	end
	local root = document[1]
	if type(root) ~= "table" or root.elem ~= "PathOfBuilding2" then
		badBuild("not a build of Path of Building for PoE2")
	end
	for _, node in ipairs(root) do
		if type(node) == "table" and node.elem == "Build" then
			return node
		end
	end
	badBuild("the build has no Build element")
end

-- The numbers PoB wrote into the build file when it was saved.
function api.savedStats(xml)
	local stats = {}
	for _, node in ipairs(parseBuild(xml)) do
		if type(node) == "table" and node.elem == "PlayerStat" and node.attrib.stat then
			stats[node.attrib.stat] = tonumber(node.attrib.value)
		end
	end
	return stats
end

-- The numbers PoB calculates now, under the names it saves them with.
local function currentStats(build)
	local output = build.calcsTab.mainOutput
	local stats = {}
	for name, value in pairs(output) do
		stats[name] = value
	end
	for _, row in ipairs(build.displayStats) do
		if row.childStat and output[row.stat] then
			stats[row.stat .. row.childStat] = output[row.stat][row.childStat]
		end
	end
	return stats
end

local function isSame(a, b)
	if a == b or (a ~= a and b ~= b) then
		return true
	end
	-- The division makes this false when one of the two is infinite or not a number.
	return math.abs(a - b) / math.max(math.abs(a), math.abs(b)) <= TOLERANCE
end

-- The saved stats that differ by more than rounding from the current ones.
function api.diffStats(saved, current)
	local differences = {}
	for stat, savedValue in pairsSortByKey(saved) do
		local currentValue = tonumber(current[stat]) or 0
		if not isSame(savedValue, currentValue) then
			table.insert(differences, {
				stat = stat,
				saved = toJsonNumber(savedValue),
				current = toJsonNumber(currentValue),
			})
		end
	end
	return differences
end

-- Opens a build in PoB and lets PoB calculate it.
local function openBuild(xml)
	-- PoB keeps parts of the previous build and trips over them when that one
	-- failed to load. So every build gets a new build screen, and what PoB
	-- keeps elsewhere is cleared.
	main.modes["BUILD"] = LoadModule("Modules/Build")
	main.popups = {}
	launch.promptMsg = nil
	wipeGlobalCache()

	main:SetMode("BUILD", false, "", xml)
	-- Not through runCallback("OnFrame"), which hides errors inside PoB.
	main:OnFrame()

	-- PoB reports a build it cannot open on the screen: as an error message,
	-- or as a popup in front of the build list or of a build without a version.
	local build = main.modes["BUILD"]
	if launch.promptMsg then
		badBuild(StripEscapes(launch.promptMsg))
	elseif main.mode ~= "BUILD" or not build.targetVersion then
		local popup = main.popups[1]
		badBuild("PoB cannot open this build" .. (popup and ": " .. popup.title or ""))
	end
	return build
end

function api.loadBuild(xml)
	local saved = api.savedStats(xml)
	local build = openBuild(xml)

	local stats = {}
	for _, name in ipairs(STATS) do
		stats[name] = toJsonNumber(build.calcsTab.mainOutput[name])
	end
	-- Without a skill PoB calculates a bare punch, which is in no socket group.
	local mainSkill = build.calcsTab.mainEnv.player.mainSkill
	local mainSkillName = mainSkill.socketGroup and build.calcsTab.calcs.getActiveSkillDisplayName(mainSkill)
	return {
		className = build.spec.curClassName,
		ascendClassName = build.spec.curAscendClassName,
		level = build.characterLevel,
		mainSkill = mainSkillName or json.null,
		stats = stats,
		mismatches = api.diffStats(saved, currentStats(build)),
	}
end

function api.methods.hello()
	return { pobVersion = launch.versionNumber, treeVersion = latestTreeVersion }
end

function api.methods.loadBuild(params)
	if type(params.xml) ~= "string" then
		error({ code = "bad_request", message = "xml must be a string" })
	end
	return api.loadBuild(params.xml)
end

return api
