-- Frames of states had two keys for the horizontal flip: "flip" only counted without "flipX". Now there is only "flipX".
-- The "flip" of a part is another setting and stays. Poses, icons and the frames inside parts have no flip of their own:
-- the game never followed one, and the backend cannot read it. There it is removed.
-- A step of an action had its first part in "held" and the others in "parts". Now "parts" has all of them in their order,
-- and is empty for a step without any.

-- `owner` names the row in the message of a failure. Other content than objects was never drawn and stays as it is.
CREATE FUNCTION pg_temp.current_frame(frame jsonb, owner text) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
    flip jsonb := frame -> 'flip';
BEGIN
    IF jsonb_typeof(frame) IS DISTINCT FROM 'object' THEN RETURN frame; END IF;
    IF flip IS NOT NULL THEN
        IF jsonb_typeof(flip) NOT IN ('boolean', 'null') THEN
            RAISE EXCEPTION '% has a sprite frame with the unknown flip %', owner, flip;
        END IF;
        frame := frame - 'flip';
        IF flip <> 'null' AND COALESCE(frame -> 'flipX', 'null') = 'null' THEN
            frame := frame || jsonb_build_object('flipX', flip);
        END IF;
    END IF;
    IF jsonb_typeof(frame -> 'parts') = 'array' THEN
        frame := jsonb_set(frame, '{parts}', pg_temp.current_parts(frame -> 'parts'));
    END IF;
    RETURN frame;
END
$$;

CREATE FUNCTION pg_temp.current_parts(parts jsonb) RETURNS jsonb
LANGUAGE sql AS $$
    SELECT COALESCE((
        SELECT jsonb_agg(CASE WHEN jsonb_typeof(item.part -> 'frame') = 'object'
            THEN item.part #- '{frame,flip}'
            ELSE item.part END ORDER BY item.position)
        FROM jsonb_array_elements(parts) WITH ORDINALITY AS item (part, position)), '[]')
$$;

CREATE FUNCTION pg_temp.current_step(step jsonb, owner text) RETURNS jsonb
LANGUAGE plpgsql AS $$
DECLARE
    held jsonb := COALESCE(step -> 'held', 'null');
    parts jsonb := COALESCE(step -> 'parts', 'null');
BEGIN
    IF jsonb_typeof(step) IS DISTINCT FROM 'object' THEN RETURN step; END IF;
    IF jsonb_typeof(held) NOT IN ('object', 'null') OR jsonb_typeof(parts) NOT IN ('array', 'null') THEN
        RAISE EXCEPTION '% has unknown parts in the action step %', owner, step -> 'id';
    END IF;
    IF parts = 'null' THEN parts := '[]'; END IF;
    IF held <> 'null' THEN parts := jsonb_build_array(held) || parts; END IF;
    step := (step - 'held') || jsonb_build_object('parts', pg_temp.current_parts(parts));
    RETURN CASE WHEN jsonb_typeof(step -> 'body') = 'object' THEN step #- '{body,flip}' ELSE step END;
END
$$;

CREATE FUNCTION pg_temp.current_state(state jsonb, owner text) RETURNS jsonb
LANGUAGE sql AS $$
    SELECT CASE WHEN jsonb_typeof(state -> 'frames') = 'array' THEN jsonb_set(state, '{frames}', COALESCE((
        SELECT jsonb_agg(pg_temp.current_frame(item.frame, owner) ORDER BY item.position)
        FROM jsonb_array_elements(state -> 'frames') WITH ORDINALITY AS item (frame, position)), '[]')) ELSE state END
$$;

CREATE FUNCTION pg_temp.current_action(action jsonb, owner text) RETURNS jsonb
LANGUAGE sql AS $$
    SELECT CASE WHEN jsonb_typeof(action -> 'sequences') = 'object' THEN jsonb_set(action, '{sequences}', COALESCE((
        SELECT jsonb_object_agg(side.facing, CASE WHEN jsonb_typeof(side.sequence -> 'steps') = 'array'
            THEN jsonb_set(side.sequence, '{steps}', COALESCE((
                SELECT jsonb_agg(pg_temp.current_step(item.step, owner) ORDER BY item.position)
                FROM jsonb_array_elements(side.sequence -> 'steps') WITH ORDINALITY AS item (step, position)), '[]'))
            ELSE side.sequence END)
        FROM jsonb_each(action -> 'sequences') AS side (facing, sequence)), '{}')) ELSE action END
$$;

UPDATE tileset
SET metadata = jsonb_set(metadata, '{states}', (
    SELECT jsonb_agg(pg_temp.current_state(item.state, 'tileset ' || tileset.id) ORDER BY item.position)
    FROM jsonb_array_elements(metadata -> 'states') WITH ORDINALITY AS item (state, position)))
WHERE jsonb_typeof(metadata -> 'states') = 'array' AND metadata -> 'states' <> '[]';

UPDATE tileset
SET metadata = jsonb_set(metadata, '{actions}', (
    SELECT jsonb_agg(pg_temp.current_action(item.action, 'tileset ' || tileset.id) ORDER BY item.position)
    FROM jsonb_array_elements(metadata -> 'actions') WITH ORDINALITY AS item (action, position)))
WHERE jsonb_typeof(metadata -> 'actions') = 'array' AND metadata -> 'actions' <> '[]';

-- The icons of items and of the HUD are single frames.
UPDATE project
SET equipment = jsonb_set(equipment, '{items}', (
    SELECT jsonb_agg(CASE WHEN jsonb_typeof(item.content #> '{icon,frame}') = 'object'
        THEN item.content #- '{icon,frame,flip}' ELSE item.content END ORDER BY item.position)
    FROM jsonb_array_elements(equipment -> 'items') WITH ORDINALITY AS item (content, position)))
WHERE jsonb_typeof(equipment -> 'items') = 'array' AND equipment -> 'items' <> '[]';

UPDATE project
SET hud_settings = jsonb_set(hud_settings, '{icons}', (
    SELECT jsonb_object_agg(icon.name, CASE WHEN jsonb_typeof(icon.content -> 'frame') = 'object'
        THEN icon.content #- '{frame,flip}' ELSE icon.content END)
    FROM jsonb_each(hud_settings -> 'icons') AS icon (name, content)))
WHERE jsonb_typeof(hud_settings -> 'icons') = 'object' AND hud_settings -> 'icons' <> '{}';

DROP FUNCTION pg_temp.current_action(jsonb, text);
DROP FUNCTION pg_temp.current_state(jsonb, text);
DROP FUNCTION pg_temp.current_step(jsonb, text);
DROP FUNCTION pg_temp.current_parts(jsonb);
DROP FUNCTION pg_temp.current_frame(jsonb, text);
