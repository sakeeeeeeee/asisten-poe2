-- Checks on the player's own laptop that PoB can be used without its window, and writes a report
-- that the player sends back. `pobhost --selftest` runs this file with the PoB folder as argument.
-- The report is in Indonesian; only its last section, with the raw errors, is meant for us.

local selftest = {}

-- Once PoB starts, stubs.lua refuses all writing through io.open. This keeps the original, which
-- only writes the report.
local openFile = io.open

local REPORT = "hasil-tes.txt"

-- An item check should not take longer, in seconds.
local TARGET_TIME = 3

-- Lua is cleaned up between two builds when it uses more than this, in kB. Builds pile up otherwise.
local MEMORY_LIMIT = 500 * 1024

-- ---- The report -------------------------------------------------------------

local failed = false
local matched = false -- Whether one of the player's own builds has the same numbers as in PoB.
local nextStep -- What the player has to do now: "again", "if_normal" or "send". Nil is the same as "send".
local results = {} -- What was tested, line by line.
local notes = {} -- What the player should know or do.
local details = {} -- Raw errors.
local buildDirs = {} -- Where builds were looked for.
local pobLog = {} -- The last lines that PoB printed.
local startTime = host.clock()
local peakMemory = 0

local function addResult(...)
	table.insert(results, table.concat({ ... }))
end

local function addNote(text)
	table.insert(notes, text)
end

-- Sending the report has priority: then there is something in it that only we can solve.
local function setNextStep(name)
	if nextStep ~= "send" then
		nextStep = name
	end
end

local function fail(nextStepName)
	failed = true
	setNextStep(nextStepName)
end

-- The outcome of the test and its exit code. Without a match for the player's own character
-- nothing is proven yet, even when everything else went well.
local function headline()
	if failed then
		return "GAGAL", 2
	elseif matched then
		return "LULUS", 0
	end
	return "BELUM LENGKAP", 4
end

-- err: a string, or an error of api.lua with a message.
local function addError(name, err)
	table.insert(details, ("[%s] %s"):format(name, type(err) == "table" and err.message or tostring(err)))
end

local function composeReport(pobDir)
	local lines = { "HASIL: " .. headline(), "" }
	local function add(items, prefix)
		for _, item in ipairs(items) do
			table.insert(lines, (prefix or "") .. item)
		end
	end
	add(results)
	if notes[1] then
		add({ "", "Catatan" })
		add(notes, "- ")
	end
	add({ "", "Rincian untuk pembuat program", "Folder PoB: " .. pobDir })
	add(buildDirs, "Folder build: ")
	add({
		("Sistem: %s %s, %s"):format(host.system, jit.arch, jit.version),
		("Memori Lua: sampai %d MB"):format(peakMemory / 1024),
		("Lama tes: %d detik"):format(host.clock() - startTime),
	})
	add(details)
	if failed and pobLog[1] then
		add({ "Tulisan terakhir dari PoB:" })
		add(pobLog, "  ")
	end
	return host.hideHome(table.concat(lines, "\n") .. "\n")
end

local function save(text)
	local file = openFile(host.startDir .. "/" .. REPORT, "w")
	return file and file:write(text) and file:close()
end

local function measureMemory()
	local memory = collectgarbage("count")
	peakMemory = math.max(peakMemory, memory)
	return memory
end

-- Shows the player what happens now. If the program dies here, the report says so.
local function step(text)
	io.stdout:write(text, "...\n")
	io.stdout:flush()
	save(host.hideHome(table.concat({
		"HASIL: GAGAL",
		"",
		"Tes berhenti sebelum selesai, di langkah: " .. text,
		"",
		"Catatan",
		'- Jalankan tes ini lagi dan tunggu sampai muncul tulisan "Tekan Enter untuk menutup jendela ini." '
			.. "Kalau berhenti di langkah yang sama, kirim laporan ini.",
		"",
	}, "\n")))
	if measureMemory() > MEMORY_LIMIT then
		collectgarbage()
	end
end

-- ---- Finding builds ---------------------------------------------------------

-- Two spellings of the same path get the same key.
local function pathKey(path)
	path = path:gsub("[/\\]+", "/")
	return jit.os == "Windows" and path:lower() or path
end

-- The folder that the player chose for builds in PoB's settings, or nil.
local function chosenBuildDir(settingsPath)
	local document = require("xml").LoadXMLFile(settingsPath)
	local root = document and document[1]
	for _, node in ipairs(type(root) == "table" and root or {}) do
		if type(node) == "table" and node.elem == "Misc" and (node.attrib.buildPath or ""):find("%S") then
			return node.attrib.buildPath
		end
	end
end

-- The folders where PoB may keep builds, whether they exist or not. An installed PoB has its
-- settings and builds in Documents, a portable one in its own folder.
function selftest.findBuildDirs(pobDir)
	local userDirs = { pobDir }
	local documents = host.documents()
	if documents then
		table.insert(userDirs, 1, documents .. "/Path of Building (PoE2)")
	end

	local dirs, seen = {}, {}
	local function add(dir)
		dir = dir:gsub("([^/\\:])[/\\]+$", "%1") -- Not of a root: "D:" is the current folder of that drive.
		if not seen[pathKey(dir)] then
			seen[pathKey(dir)] = true
			table.insert(dirs, dir)
		end
	end
	for _, userDir in ipairs(userDirs) do
		local chosen = chosenBuildDir(userDir .. "/Settings.xml")
		if chosen then
			add(chosen)
		end
	end
	for _, userDir in ipairs(userDirs) do
		add(userDir .. "/Builds")
	end
	return dirs
end

-- Adds the build files in `dir` and two levels of folders below it to `builds`, as { name, path }.
-- seen: the files that are already in it. Returns false when the folder cannot be read.
local function addBuilds(builds, seen, dir, prefix, level)
	local entries = host.listdir(dir)
	if not entries then
		return false
	end
	table.sort(entries, function(a, b)
		return a.name < b.name
	end)
	for _, entry in ipairs(entries) do
		local path = dir .. "/" .. entry.name
		if entry.isDir then
			if level < 2 then
				addBuilds(builds, seen, path, prefix .. entry.name .. "/", level + 1)
			end
		elseif entry.name:lower():find("%.xml$") and not seen[pathKey(path)] then
			seen[pathKey(path)] = true
			table.insert(builds, { name = prefix .. entry.name:sub(1, -5), path = path })
		end
	end
	return true
end

local function findBuilds(pobDir)
	local builds, seen = {}, {}
	for _, dir in ipairs(selftest.findBuildDirs(pobDir)) do
		local before = #builds
		local exists = addBuilds(builds, seen, dir, "", 0)
		table.insert(buildDirs, dir .. (exists and (" (%d file)"):format(#builds - before) or " (tidak ada)"))
	end
	return builds
end

-- ---- Testing ----------------------------------------------------------------

-- Like pcall, but a crash comes back with its traceback. Errors of api.lua are tables.
local function try(func, ...)
	return xpcall(func, function(err)
		return type(err) == "table" and err or debug.traceback(tostring(err), 2)
	end, ...)
end

local function readFile(path)
	local file, message = io.open(path, "r")
	if not file then
		return nil, message
	end
	local text = file:read("*a")
	file:close()
	if not text then
		return nil, path .. ": cannot be read"
	end
	return text
end

-- api.lua writes infinity as 1e308.
local function formatNumber(value)
	return math.abs(value) >= 1e308 and "tak-terbatas" or ("%.10g"):format(value)
end

local function describeMismatches(mismatches, limit)
	local parts = {}
	for i = 1, math.min(limit, #mismatches) do
		local mismatch = mismatches[i]
		parts[i] = ("%s PoB=%s mesin=%s"):format(mismatch.stat, formatNumber(mismatch.saved), formatNumber(mismatch.current))
	end
	if #mismatches > limit then
		table.insert(parts, ("dan %d angka lain"):format(#mismatches - limit))
	end
	return table.concat(parts, ", ")
end

-- Loads a build and compares it with the numbers that PoB saved in it. Adds the result to the
-- report and returns "same", "different", "all different", "nothing" (no numbers to compare),
-- "skipped" or "crashed". For "all different", numbers that are saved as 0 do not count: a number
-- that PoB no longer calculates is 0 as well.
local function checkBuild(api, name, path)
	local xml, message = readFile(path)
	if not xml then
		addResult(name, ": dilewati (file tidak bisa dibuka)")
		addError(name, message)
		return "skipped"
	end
	local ok, info = try(api.loadBuild, xml)
	if not ok then
		addError(name, info)
		if type(info) == "table" and info.code == "bad_build" then
			addResult(name, ": dilewati (file tidak terbaca)")
			return "skipped"
		end
		addResult(name, ": PoB error saat menghitung build ini")
		return "crashed"
	end

	local compared, matching = 0, 0
	for _, value in pairs(api.savedStats(xml)) do
		compared = compared + 1
		matching = matching + (value ~= 0 and 1 or 0)
	end
	for _, mismatch in ipairs(info.mismatches) do
		matching = matching - (mismatch.saved ~= 0 and 1 or 0)
	end
	if compared == 0 then
		addResult(name, ": tidak bisa dibandingkan (tidak ada angka dari PoB di file ini)")
		return "nothing"
	elseif info.mismatches[1] then
		addResult(name, ": beda angka, ", describeMismatches(info.mismatches, 3))
		if #info.mismatches > 3 then
			addError(name, describeMismatches(info.mismatches, #info.mismatches))
		end
		return matching == 0 and "all different" or "different"
	end
	addResult(name, (": cocok, %d angka dibandingkan"):format(compared))
	return "same"
end

-- Compares the numbers with the ring on the example build with the ones that PoB gave when the
-- example was made. Returns the line for the report.
local function judgeRing(api, slots, expected)
	local after = {}
	for _, slot in ipairs(slots) do
		after[slot.slot] = slot.after
	end
	local compared, different = 0, 0
	for slotName, stats in pairsSortByKey(expected) do
		for _ in pairs(stats) do
			compared = compared + 1
		end
		local mismatches = api.diffStats(stats, after[slotName] or {})
		different = different + #mismatches
		if mismatches[1] then
			addError("Build contoh, cek item, " .. slotName, describeMismatches(mismatches, #mismatches))
		end
	end
	if different > 0 or compared == 0 then
		fail("send")
		return ("  Hasil ring beda di %d dari %d angka"):format(different, compared)
	end
	return ("  Hasil ring cocok, %d angka dibandingkan"):format(compared)
end

-- Tries the ring on the build that is loaded now. Returns the lines for the report, and what
-- api.compareItem says about each slot, or nil after a failure.
local function checkRing(api, name, ring)
	local start = host.clock()
	local ok, result = try(api.compareItem, ring)
	local seconds = math.floor((host.clock() - start) * 10 + 0.5) / 10
	if not ok or not result.slots[1] then
		fail("send")
		addError(name .. ", cek item", ok and "the ring fits no slot" or result)
		return { name .. (ok and ": ring tidak masuk ke slot mana pun" or ": PoB error saat mencoba ring") }
	end

	local time = ("%.1f"):format(seconds):gsub("%.", ",")
	local lines = { ("%s: %s detik untuk %d slot%s"):format(name, time, #result.slots,
		seconds > TARGET_TIME and (" (lebih lama dari target %d detik)"):format(TARGET_TIME) or "") }
	for _, slot in ipairs(result.slots) do
		local changes = {}
		for _, stat in ipairs({ "Life", "FireResist", "CombinedDPS" }) do
			table.insert(changes, ("%s %.0f jadi %.0f"):format(stat, slot.before[stat], slot.after[stat]))
		end
		local replaced = type(slot.replaces) == "string" and "mengganti " .. slot.replaces or "tadinya kosong"
		table.insert(lines, ("  %s (%s): %s"):format(slot.slot, replaced, table.concat(changes, ", ")))
	end
	return lines, result.slots
end

local function startPob()
	step("Menyalakan Path of Building, tunggu beberapa detik")
	local stubs = dofile(host.scriptDir .. "/stubs.lua")
	local ok, err = try(stubs.boot, function(line)
		table.insert(pobLog, line)
		if #pobLog > 20 then
			table.remove(pobLog, 1)
		end
	end)
	if ok then
		addResult("Path of Building: versi ", launch.versionNumber)
		return true
	end
	if tostring(err):find(stubs.FIRST_RUN, 1, true) then
		fail("again")
		addResult("Path of Building: belum pernah dibuka sejak dipasang")
		addNote("Buka Path of Building sekali, tunggu sampai selesai menyiapkan diri, lalu tutup. "
			.. "Setelah itu jalankan tes ini lagi.")
	else
		fail("if_normal")
		addResult("Path of Building: tidak bisa dinyalakan")
		addNote("Coba buka Path of Building seperti biasa. Kalau di sana juga error, pasang ulang, "
			.. "lalu jalankan tes ini lagi. Kalau di sana normal, kirim laporan ini.")
		addError("menyalakan PoB", err)
	end
	return false
end

-- Tests the example build, and the ring on it. reference: what reference.json says about them.
-- Returns the lines about the ring.
local function checkReference(api, reference)
	local isSameVersion = launch.versionNumber == reference.pobVersion
	step("Mencocokkan build contoh")
	local status = checkBuild(api, "Build contoh", host.scriptDir .. "/../../reference.xml")
	if status == "different" and not isSameVersion then
		addNote(("Build contoh dibuat dengan PoB %s, sedangkan PoB kamu versi %s. "):format(reference.pobVersion, launch.versionNumber)
			.. "Selisih di build contoh jadi wajar dan tidak dihitung gagal.")
	elseif status ~= "same" then
		fail("send")
	end
	if status == "nothing" or status == "skipped" or status == "crashed" then
		return {}
	end

	step("Mencoba ring di build contoh")
	local lines, slots = checkRing(api, "Build contoh", reference.item)
	if slots then
		table.insert(lines, isSameVersion and judgeRing(api, slots, reference.after)
			or "  Hasil ring tidak dinilai, karena versi PoB berbeda")
	end
	return lines
end

-- How to save a build again in PoB, which disables its Save button while a build has no changes.
local SAVE_AGAIN = "buka build itu di PoB, simpan lagi, lalu jalankan tes ini lagi. "
	.. 'Kalau tombol "Save" abu-abu, ketik satu huruf di tab "Notes" dulu.'

-- Tells the player what to do about builds that did not match. count: how many builds had each result.
local function addBuildNotes(count, total)
	if total == 0 then
		setNextStep("again")
		addNote("Belum ada karakter tersimpan di PoB. Impor karaktermu di PoB, simpan, lalu jalankan tes ini lagi. "
			.. "Kalau sebenarnya sudah tersimpan, kirim laporan ini dan sebutkan nama foldernya.")
		return
	end
	if count.different > 0 then
		fail("again")
		addNote("Build yang beda angka mungkin disimpan dengan PoB versi lama. Untuk memastikannya, " .. SAVE_AGAIN
			.. " Kalau masih beda, kirim laporan ini.")
	end
	if count.nothing > 0 and matched then
		addNote("Build yang tidak bisa dibandingkan tidak ikut dinilai. Kalau mau ikut dites, " .. SAVE_AGAIN)
	elseif count.nothing > 0 then
		setNextStep("again")
		addNote("Untuk build yang tidak bisa dibandingkan: " .. SAVE_AGAIN)
	end
	if count.skipped == total then
		addNote("Semua build dilewati. Kirim laporan ini, dan sebutkan kalau build itu sebenarnya bisa dibuka di PoB. "
			.. "Setelah itu impor karaktermu di PoB, simpan sebagai build baru, lalu jalankan tes ini lagi.")
	elseif count.skipped > 0 then
		addNote("Kalau build yang dilewati sebenarnya bisa dibuka di PoB, sebutkan itu saat mengirim laporan ini.")
	end
	if not matched then
		addNote("Belum ada karaktermu yang cocok, jadi hitungan untuk karaktermu sendiri belum terbukti.")
	end
end

-- Tests the player's own builds, and the ring on the first one that matches. Returns the lines about the ring.
local function checkPlayerBuilds(api, builds, ring)
	local ringLines = {}
	local count = { same = 0, different = 0, nothing = 0, skipped = 0, crashed = 0 }
	if builds[1] then
		addResult("")
		addResult("Karaktermu")
	end
	for i, build in ipairs(builds) do
		step(("Mencocokkan karakter %d dari %d: %s"):format(i, #builds, build.name))
		local status = checkBuild(api, build.name, build.path)
		if status == "all different" then
			status = "different"
		end
		count[status] = count[status] + 1
		if status == "crashed" then
			fail("send")
		elseif status == "same" and not matched then
			matched = true
			step("Mencoba ring di " .. build.name)
			ringLines = checkRing(api, build.name, ring)
		end
	end
	addBuildNotes(count, #builds)
	return ringLines
end

local function runTests(pobDir)
	if not startPob() then
		return
	end
	local api = dofile(host.scriptDir .. "/api.lua")
	local reference = require("dkjson").decode((assert(readFile(host.scriptDir .. "/../../reference.json"))))
	local onReference = checkReference(api, reference)
	local onPlayerBuild = checkPlayerBuilds(api, findBuilds(pobDir), reference.item)

	addResult("")
	addResult("Cek item: mencoba satu ring")
	for _, lines in ipairs({ onReference, onPlayerBuild }) do
		for _, line in ipairs(lines) do
			addResult(line)
		end
	end
	if not onReference[1] and not onPlayerBuild[1] then
		addResult("Tidak dijalankan, karena tidak ada build yang cocok")
	end
	measureMemory()
end

local NEXT_STEPS = {
	again = "Ikuti Catatan di atas, lalu jalankan tes ini lagi.",
	if_normal = "Ikuti Catatan di atas. Kalau Path of Building (PoE2) sendiri normal, kirim laporan itu.",
	send = "Kirim laporan itu.",
}

local pobDir = ...
if pobDir then -- Nil when a test only wants the functions.
	if host.systemNote then
		addNote(host.systemNote)
	end
	local ok, err = try(runTests, pobDir)
	if not ok then
		fail("send")
		addResult("Tes berhenti karena error")
		addError("tes", err)
	end

	local report = composeReport(pobDir)
	local result, exitCode = headline()
	if save(report) then
		io.stdout:write("\nSelesai. HASIL: ", result, "\n")
		if notes[1] then
			io.stdout:write("\nCatatan\n- ", table.concat(notes, "\n- "), "\n")
		end
		io.stdout:write("\nLaporan disimpan sebagai ", REPORT, " di folder: ", host.startDir, "\n")
	else
		io.stdout:write("\n", report, "\n",
			"Laporan tidak bisa disimpan sebagai ", REPORT, " di folder: ", host.startDir, "\n",
			"Sebagai gantinya, salin tulisan di atas.\n")
	end
	io.stdout:write(NEXT_STEPS[nextStep or "send"], "\n")
	io.stdout:flush()
	return exitCode
end

return selftest
