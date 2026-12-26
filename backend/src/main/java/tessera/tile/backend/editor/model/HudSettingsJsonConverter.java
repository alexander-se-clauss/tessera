package tessera.tile.backend.editor.model;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class HudSettingsJsonConverter implements AttributeConverter<HudSettingsData, String> {

    @Override
    public String convertToDatabaseColumn(HudSettingsData attribute) {
        return attribute == null ? null : JsonSupport.writeValue(attribute);
    }

    @Override
    public HudSettingsData convertToEntityAttribute(String dbData) {
        return dbData == null ? null : JsonSupport.readValue(dbData, HudSettingsData.class);
    }
}
