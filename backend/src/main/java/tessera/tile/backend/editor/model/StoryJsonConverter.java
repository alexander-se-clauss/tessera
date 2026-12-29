package tessera.tile.backend.editor.model;

import jakarta.persistence.AttributeConverter;
import jakarta.persistence.Converter;

@Converter
public class StoryJsonConverter implements AttributeConverter<StoryData, String> {

    @Override
    public String convertToDatabaseColumn(StoryData attribute) {
        return attribute == null ? null : JsonSupport.writeValue(attribute);
    }

    @Override
    public StoryData convertToEntityAttribute(String dbData) {
        return dbData == null ? null : JsonSupport.readValue(dbData, StoryData.class);
    }
}
