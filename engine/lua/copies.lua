-- Notices that the player copied something in the game, from what Windows tells about the clipboard without opening it:
-- the number that changes with every copy, which window is in front, and which one filled the clipboard.
-- windows: number(), front(), owner(), title(window), class(window), process(window). A window that nobody knows is nil.
-- Returns the function that looks once, and one that tells whether a window is that of the game.
return function(windows, title)
	local last = windows.number()
	local change

	-- The kind of window that the games of Grinding Gear Games have, for when the title is a little different. The first
	-- Path of Exile has it too.
	local function isGame(window)
		local name = windows.title(window)
		return name == title or windows.class(window) == "POEWindowClass" and name ~= "Path of Exile"
	end

	local function isFromGame()
		local front, owner = windows.front(), windows.owner()
		return front ~= nil and isGame(front) and (owner == nil or windows.process(owner) == windows.process(front))
	end

	-- Returns "game" or "other" once for every copy, or nil. One copy can change the number several times, so it
	-- waits until the number stays the same.
	local function poll()
		local number = windows.number()
		-- Windows says 0 when it does not want to tell, for example while the screen is locked.
		if number ~= 0 and number ~= last then
			last = number
			change = change ~= "other" and isFromGame() and "game" or "other"
			return nil
		end
		local done = change
		change = nil
		return done
	end
	return poll, isGame
end
